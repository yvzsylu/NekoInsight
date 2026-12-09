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
}

/** How long a model whose daily quota ran out is skipped before trying it again. */
const EXHAUSTED_SKIP_MS = 15 * 60 * 1000;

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
  /** Models whose daily quota ran out, with the time it was seen (per isolate). */
  static readonly exhausted = new Map<string, number>();

  constructor(options: GeminiOptions) {
    this.#fallback = options.fallback ?? { smart: 'fast' };
    this.#now = options.now ?? Date.now;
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
    const seen = GeminiProvider.exhausted.get(model);
    if (fallbackModel && seen !== undefined && this.#now() - seen < EXHAUSTED_SKIP_MS) model = fallbackModel;
    const responseJsonSchema = toResponseSchema(request.schema);
    const messages = [...request.messages];
    const started = performance.now();
    let usage = ZERO_USAGE;
    let lastIssues: string[] = [];

    for (let attempt = 1; attempt <= this.#retry.maxAttempts; attempt += 1) {
      let response: Awaited<ReturnType<GenerateContentFn>>;
      try {
        response = await this.#generate({
          model,
          contents: toContents(messages),
          config: {
            systemInstruction: request.system,
            responseMimeType: 'application/json',
            responseJsonSchema,
            abortSignal: AbortSignal.timeout(this.#timeoutMs),
            ...(request.thinking === 'low' ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          },
        });
      } catch (error) {
        const status = error instanceof ApiError ? error.status : undefined;
        const message = error instanceof Error ? error.message : '';
        if (isDailyQuotaError(status, message) && fallbackModel && model !== fallbackModel) {
          // Waiting hours for a daily quota is pointless: switch tiers now, without spending an attempt.
          GeminiProvider.exhausted.set(model, this.#now());
          console.warn(JSON.stringify({ level: 'warn', event: 'llm_daily_quota', model, fallback: fallbackModel }));
          model = fallbackModel;
          attempt -= 1;
          continue;
        }
        const timedOut = error instanceof DOMException &&
          (error.name === 'TimeoutError' || error.name === 'AbortError');
        const retryable = timedOut || isRetryableStatus(status) || (status === undefined && error instanceof TypeError);
        if (!retryable || attempt === this.#retry.maxAttempts) {
          const reason = timedOut ? 'timeout' : status ? `HTTP ${status}` : 'network error';
          throw new LlmUnavailableError(`${request.name}: model call failed (${reason})`, { cause: error });
        }
        const backoff = backoffMs(attempt, this.#retry);
        const delay = status === 429 ? rateLimitDelayMs(message, backoff) : backoff;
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
}
