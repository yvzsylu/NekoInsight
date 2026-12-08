import type { z } from '../deps.ts';
import { parseModelJson } from './parse.ts';
import { LlmOutputError, type LlmProvider, type LlmRequest, type LlmResult } from './types.ts';

/** Deterministic key for a request: `<name>:<sha256 of fixtureKey or full prompt>` (first 16 hex chars). */
export async function fixtureKeyOf(
  request: Pick<LlmRequest<z.ZodType>, 'name' | 'system' | 'messages' | 'fixtureKey'>,
) {
  const input = request.fixtureKey ??
    [request.system, ...request.messages.map((m) => `${m.role}: ${m.text}`)].join('\n---\n');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  return `${request.name}:${hex.slice(0, 16)}`;
}

export type MockResponder = (request: LlmRequest<z.ZodType>) => unknown;

export interface MockOptions {
  /** Canned responses keyed by `fixtureKeyOf`. */
  fixtures?: Record<string, unknown>;
  /** Fallback per task name, for responses derived from the request. */
  responders?: Record<string, MockResponder>;
}

/** Offline provider for tests and `LLM_PROVIDER=mock`. Responses still go through schema validation. */
export class MockProvider implements LlmProvider {
  readonly calls: Array<{ name: string; key: string }> = [];
  readonly #fixtures: Record<string, unknown>;
  readonly #responders: Record<string, MockResponder>;

  constructor(options: MockOptions = {}) {
    this.#fixtures = options.fixtures ?? {};
    this.#responders = options.responders ?? {};
  }

  async generateJson<T extends z.ZodType>(request: LlmRequest<T>): Promise<LlmResult<z.infer<T>>> {
    const key = await fixtureKeyOf(request);
    this.calls.push({ name: request.name, key });
    let raw: unknown;
    if (key in this.#fixtures) {
      raw = this.#fixtures[key];
    } else if (this.#responders[request.name]) {
      raw = this.#responders[request.name]!(request);
    } else {
      throw new Error(`MockProvider: no fixture for ${key} and no responder for ${request.name}`);
    }
    const parsed = parseModelJson(request.schema, JSON.stringify(raw));
    if (!parsed.ok) throw new LlmOutputError(request.name, parsed.issues);
    const text = JSON.stringify(raw);
    const inputTokens = Math.ceil(
      (request.system.length + request.messages.reduce((n, m) => n + m.text.length, 0)) / 4,
    );
    const outputTokens = Math.ceil(text.length / 4);
    return {
      data: parsed.data,
      model: `mock-${request.model}`,
      usage: { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens },
      latencyMs: 0,
      attempts: 1,
    };
  }
}
