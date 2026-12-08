import type { Env } from '../env.ts';
import { GeminiProvider } from './gemini.ts';
import { MockProvider, type MockOptions } from './mock.ts';
import type { LlmProvider } from './types.ts';

export * from './types.ts';
export { GeminiProvider } from './gemini.ts';
export { fixtureKeyOf, MockProvider } from './mock.ts';

/** The provider selected by LLM_PROVIDER. Every AI call in the backend goes through this. */
export function createProvider(
  env: Pick<Env, 'LLM_PROVIDER' | 'GEMINI_API_KEY' | 'GEMINI_MODEL_SMART' | 'GEMINI_MODEL_FAST'> & {
    LLM_TIMEOUT_MS?: number;
  },
  mock: MockOptions = {},
): LlmProvider {
  if (env.LLM_PROVIDER === 'mock') return new MockProvider(mock);
  if (!env.GEMINI_API_KEY || !env.GEMINI_MODEL_SMART || !env.GEMINI_MODEL_FAST) {
    throw new Error('Gemini provider needs GEMINI_API_KEY, GEMINI_MODEL_SMART and GEMINI_MODEL_FAST');
  }
  return new GeminiProvider({
    apiKey: env.GEMINI_API_KEY,
    models: { smart: env.GEMINI_MODEL_SMART, fast: env.GEMINI_MODEL_FAST },
    ...(env.LLM_TIMEOUT_MS ? { timeoutMs: env.LLM_TIMEOUT_MS } : {}),
  });
}
