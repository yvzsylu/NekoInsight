import { z } from './deps.ts';
import { LlmOutputError, LlmUnavailableError } from './llm/types.ts';

/** Error codes clients map to localized messages. */
export type ErrorCode =
  | 'bad_request'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'payload_too_large'
  | 'rate_limited'
  | 'daily_cap_reached'
  | 'upstream_unavailable'
  | 'internal';

const STATUS: Record<ErrorCode, number> = {
  bad_request: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  payload_too_large: 413,
  rate_limited: 429,
  daily_cap_reached: 429,
  upstream_unavailable: 503,
  internal: 500,
};

/** An error that is safe to show to the caller (message and details are public). */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly details: Record<string, unknown> | undefined;

  constructor(code: ErrorCode, message: string, details?: Record<string, unknown>, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'AppError';
    this.code = code;
    this.details = details;
  }

  get status(): number {
    return STATUS[this.code];
  }
}

export interface ErrorBody {
  error: { code: ErrorCode; message: string; details?: Record<string, unknown> };
  requestId: string;
}

export function jsonResponse(body: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...Object.fromEntries(new Headers(headers)) },
  });
}

/**
 * Converts any thrown value into a safe response. Unexpected errors are logged
 * with the request id and answered with a generic message only.
 */
export function errorResponse(error: unknown, requestId: string): Response {
  if (error instanceof AppError) {
    if (error.status >= 500) logError(requestId, error);
    const body: ErrorBody = { error: { code: error.code, message: error.message }, requestId };
    if (error.details) body.error.details = error.details;
    return jsonResponse(body, error.status);
  }
  if (error instanceof z.ZodError) {
    const issues = error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }));
    const body: ErrorBody = {
      error: { code: 'bad_request', message: 'Invalid request', details: { issues } },
      requestId,
    };
    return jsonResponse(body, 400);
  }
  if (error instanceof LlmUnavailableError || error instanceof LlmOutputError) {
    logError(requestId, error);
    const message = error instanceof LlmUnavailableError
      ? 'The AI service is busy, please try again'
      : 'The AI returned an unusable answer, please try again';
    return jsonResponse({ error: { code: 'upstream_unavailable', message }, requestId } satisfies ErrorBody, 503);
  }
  logError(requestId, error);
  const body: ErrorBody = { error: { code: 'internal', message: 'Internal error' }, requestId };
  return jsonResponse(body, 500);
}

function logError(requestId: string, error: unknown): void {
  const described = error instanceof Error
    ? { name: error.name, message: error.message, stack: error.stack, cause: String(error.cause ?? '') }
    : { value: String(error) };
  console.error(JSON.stringify({ level: 'error', requestId, error: described }));
}
