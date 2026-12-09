import { ApiError, GoogleGenAI, ThinkingLevel, type z } from '../deps.ts';
import { toResponseSchema } from './json-schema.ts';
import { correctionMessage, parseModelJson } from './parse.ts';
import { backoffMs, DEFAULT_RETRY, isRetryableStatus, rateLimitDelayMs, type RetryPolicy } from './retry.ts';
import {
  addUsage,
  type LlmMessage,
  LlmOutputError,
  type LlmProvider,
  type LlmRequest,
  type LlmResult,
  LlmUnavailableError,
  type LlmUsage,
  type ModelTier,
  ZERO_USAGE,
} from './types.ts';

/** The part of the SDK this provider uses; injectable for tests. */
export interface GenerateContentFn {
  (params: {
    model: string;
    contents: Array<{ role: string; parts: Array<{ text: string }> }>;
    config: Record<string, unknown>;
  }): Promise<{
    text?: string | undefined;
    usageMetadata?: {
      promptTokenCount?: number | undefined;
      candidatesTokenCount?: number | undefined;
      thoughtsTokenCount?: number | undefined;
      totalTokenCount?: number | undefined;
    } | undefined;
  }>;
}

export interface GeminiOptions {
  apiKey: string;
  models: Record<ModelTier, string>;
  timeoutMs?: number;
  retry?: Partial<RetryPolicy>;
  /** Override for tests; defaults to the official SDK. */
  generateContent?: GenerateContentFn;
  /** Tier to use when a tier's daily quota is exhausted (default: smart → fast). */
  fallback?: Partial<Record<ModelTier, ModelTier>>;
  now?: () => number;
  /**
   * Epoch ms by which every call (with its retries) must be done, so a job ends before the Edge
   * Runtime's wall-clock limit kills it. Each call's timeout is cut to the time that is left.
   */
  deadlineAt?: number;
}

/** Below this much time left, a new model call is not started. */
const MIN_CALL_MS = 3_000;

/** How long a model whose daily quota ran out is skipped before trying it again. */
const QUOTA_SKIP_MS = 15 * 60 * 1000;
/** How long a model that was overloaded (503) or too slow is skipped before trying it again. */
const OVERLOAD_SKIP_MS = 3 * 60 * 1000;

/** Free-tier daily quota errors name a per-day quota id (e.g. GenerateRequestsPerDayPerProjectPerModel-FreeTier). */
export function isDailyQuotaError(status: number | undefined, message: string): boolean {
  return status === 429 && /PerDay/i.test(message);
}

function usageOf(meta: Awaited<ReturnType<GenerateContentFn>>['usageMetadata']): LlmUsage {
  const input = meta?.promptTokenCount ?? 0;
  const output = (meta?.candidatesTokenCount ?? 0) + (meta?.thoughtsTokenCount ?? 0);
  return { inputTokens: input, outputTokens: output, totalTokens: meta?.totalTokenCount ?? input + output };
}

function toContents(messages: LlmMessage[]) {
  return messages.map((m) => ({ role: m.role, parts: [{ text: m.text }] }));
}

export class GeminiProvider implements LlmProvider {
  readonly #models: Record<ModelTier, string>;
  readonly #timeoutMs: number;
  readonly #retry: RetryPolicy;
  readonly #generate: GenerateContentFn;
  readonly #fallback: Partial<Record<ModelTier, ModelTier>>;
  readonly #now: () => number;
  readonly #deadlineAt: number | undefined;
  /** Models to skip (daily quota used up, overloaded or too slow) until the given epoch ms, per isolate. */
  static readonly skipUntil = new Map<string, number>();

  constructor(options: GeminiOptions) {
    this.#fallback = options.fallback ?? { smart: 'fast' };
    this.#now = options.now ?? Date.now;
    this.#deadlineAt = options.deadlineAt;
    this.#models = options.models;
    this.#timeoutMs = options.timeoutMs ?? 90_000;
    this.#retry = { ...DEFAULT_RETRY, ...options.retry };
    if (options.generateContent) {
      this.#generate = options.generateContent;
    } else {
      // SDK-level retries are off: this class owns retry/backoff so it is bounded and testable.
      const client = new GoogleGenAI({ apiKey: options.apiKey, httpOptions: { retryOptions: { attempts: 1 } } });
      this.#generate = (params) => client.models.generateContent(params);
    }
  }

  async generateJson<T extends z.ZodType>(request: LlmRequest<T>): Promise<LlmResult<z.infer<T>>> {
    const fallbackTier = this.#fallback[request.model];
    const fallbackModel = fallbackTier ? this.#models[fallbackTier] : undefined;
    let model = this.#models[request.model];
    const skipUntil = GeminiProvider.skipUntil.get(model);
    if (fallbackModel && skipUntil !== undefined && this.#now() < skipUntil) model = fallbackModel;
    const responseJsonSchema = toResponseSchema(request.schema);
    const messages = [...request.messages];
    const started = performance.now();
    let usage = ZERO_USAGE;
    let lastIssues: string[] = [];

    for (let attempt = 1; attempt <= this.#retry.maxAttempts; attempt += 1) {
      const left = this.#timeLeft();
      if (left < MIN_CALL_MS) throw new LlmUnavailableError(`${request.name}: time budget used up`);
      let response: Awaited<ReturnType<GenerateContentFn>>;
      try {
        response = await this.#generate({
          model,
          contents: toContents(messages),
          config: {
            systemInstruction: request.system,
            responseMimeType: 'application/json',
            responseJsonSchema,
            abortSignal: AbortSignal.timeout(Math.min(this.#timeoutMs, left)),
            ...(request.thinking === 'low' ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          },
        });
      } catch (error) {
        const status = error instanceof ApiError ? error.status : undefined;
        const message = error instanceof Error ? error.message : '';
        const timedOut = error instanceof DOMException &&
          (error.name === 'TimeoutError' || error.name === 'AbortError');
        const reason = timedOut ? 'timeout' : status ? `HTTP ${status}` : 'network error';
        const quota = isDailyQuotaError(status, message);
        const overloaded = timedOut || status === 503 || status === 529;
        if ((quota || overloaded) && fallbackModel && model !== fallbackModel) {
          // Waiting for a used-up, overloaded or slow model is pointless: switch tiers now, keep using the
          // fallback for a while, and give it its own attempts.
          GeminiProvider.skipUntil.set(model, this.#now() + (quota ? QUOTA_SKIP_MS : OVERLOAD_SKIP_MS));
          const event = quota ? 'llm_daily_quota' : 'llm_overloaded_fallback';
          console.warn(JSON.stringify({ level: 'warn', event, model, fallback: fallbackModel, reason }));
          model = fallbackModel;
          attempt -= 1;
          continue;
        }
        const retryable = timedOut || isRetryableStatus(status) || (status === undefined && error instanceof TypeError);
        if (!retryable || quota || attempt === this.#retry.maxAttempts) {
          throw new LlmUnavailableError(`${request.name}: model call failed (${reason})`, { cause: error });
        }
        const backoff = backoffMs(attempt, this.#retry);
        const delay = status === 429 ? rateLimitDelayMs(message, backoff) : backoff;
        if (this.#timeLeft() - delay < MIN_CALL_MS) {
          throw new LlmUnavailableError(`${request.name}: model call failed (${reason}); no time left to retry`, {
            cause: error,
          });
        }
        await this.#retry.sleep(delay);
        continue;
      }

      usage = addUsage(usage, usageOf(response.usageMetadata));
      const parsed = parseModelJson(request.schema, response.text);
      if (parsed.ok) {
        return {
          data: parsed.data,
          model,
          usage,
          latencyMs: Math.round(performance.now() - started),
          attempts: attempt,
        };
      }
      lastIssues = parsed.issues;
      if (response.text) messages.push({ role: 'model', text: response.text });
      messages.push({ role: 'user', text: correctionMessage(parsed.issues) });
    }
    throw new LlmOutputError(request.name, lastIssues);
  }

  #timeLeft(): number {
    return this.#deadlineAt === undefined ? Number.POSITIVE_INFINITY : this.#deadlineAt - this.#now();
  }
}
