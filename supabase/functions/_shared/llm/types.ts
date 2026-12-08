import type { z } from '../deps.ts';

/** Model tiers; the concrete model ids come from env (GEMINI_MODEL_SMART / GEMINI_MODEL_FAST). */
export type ModelTier = 'smart' | 'fast';

export interface LlmMessage {
  role: 'user' | 'model';
  text: string;
}

export interface LlmRequest<T extends z.ZodType> {
  /** Stable task name, e.g. `report.plan`; used for logs and mock fixtures. */
  name: string;
  schema: T;
  system: string;
  messages: LlmMessage[];
  model: ModelTier;
  /**
   * Optional stable input for the mock fixture key (e.g. the user question),
   * so fixtures survive prompt changes such as today's date.
   */
  fixtureKey?: string;
  /** `low` trades reasoning depth for latency (repair, narration); default lets the model decide. */
  thinking?: 'low' | 'default';
}

export interface LlmUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface LlmResult<T> {
  data: T;
  model: string;
  usage: LlmUsage;
  latencyMs: number;
  attempts: number;
}

export interface LlmProvider {
  generateJson<T extends z.ZodType>(request: LlmRequest<T>): Promise<LlmResult<z.infer<T>>>;
}

export const ZERO_USAGE: LlmUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };

export function addUsage(a: LlmUsage, b: LlmUsage): LlmUsage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    totalTokens: a.totalTokens + b.totalTokens,
  };
}

/** The model returned something that does not match the schema even after retries. */
export class LlmOutputError extends Error {
  constructor(name: string, readonly issues: string[]) {
    super(`${name}: model output failed validation (${issues.slice(0, 3).join('; ')})`);
    this.name = 'LlmOutputError';
  }
}

/** The provider could not be reached or kept failing (rate limit, outage, timeout). */
export class LlmUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'LlmUnavailableError';
  }
}
