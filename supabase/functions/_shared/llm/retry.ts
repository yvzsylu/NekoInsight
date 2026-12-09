export interface RetryPolicy {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  sleep: (ms: number) => Promise<void>;
  random: () => number;
}

export const DEFAULT_RETRY: RetryPolicy = {
  // Short overloads (503) often clear within seconds; the job's deadline bounds the total wait.
  maxAttempts: 4,
  baseDelayMs: 600,
  maxDelayMs: 8_000,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  random: Math.random,
};

/** Exponential backoff with full jitter: random(0, min(max, base * 2^(attempt-1))). */
export function backoffMs(attempt: number, policy: Pick<RetryPolicy, 'baseDelayMs' | 'maxDelayMs' | 'random'>): number {
  const ceiling = Math.min(policy.maxDelayMs, policy.baseDelayMs * 2 ** (attempt - 1));
  return Math.round(policy.random() * ceiling);
}

const MAX_SERVER_DELAY_MS = 30_000;
const MIN_RATE_LIMIT_DELAY_MS = 5_000;

/**
 * Delay before retrying a rate-limited (429) call: the server's RetryInfo
 * `retryDelay` when present (capped), otherwise at least 5 s.
 */
export function rateLimitDelayMs(message: string, fallbackMs: number): number {
  const match = /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(message);
  if (match) return Math.min(MAX_SERVER_DELAY_MS, Math.ceil(Number(match[1]) * 1000) + 250);
  return Math.max(MIN_RATE_LIMIT_DELAY_MS, fallbackMs);
}

const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504, 529]);

export function isRetryableStatus(status: number | undefined): boolean {
  return status !== undefined && RETRYABLE_STATUS.has(status);
}
