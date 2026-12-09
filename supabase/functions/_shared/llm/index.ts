import type { Env } from '../env.ts';
import { GeminiProvider } from './gemini.ts';
import { type MockOptions, MockProvider } from './mock.ts';
import type { LlmProvider, ModelTier } from './types.ts';

export * from './types.ts';
export { GeminiProvider } from './gemini.ts';
export { fixtureKeyOf, MockProvider } from './mock.ts';

/** Model ids per tier; with `fast`, smart-tier calls run on the fast model as well. */
export function modelsFor(models: Record<ModelTier, string>, tier: ModelTier): Record<ModelTier, string> {
  return tier === 'smart' ? models : { smart: models.fast, fast: models.fast };
}

/** The provider selected by LLM_PROVIDER. Every AI call in the backend goes through this. */
export function createProvider(
  env: Pick<Env, 'LLM_PROVIDER' | 'GEMINI_API_KEY' | 'GEMINI_MODEL_SMART' | 'GEMINI_MODEL_FAST'> & {
    LLM_TIMEOUT_MS?: number;
  },
  mock: MockOptions = {},
  options: {
    /** `fast` runs smart-tier calls on the fast model too (the day's smart budget is used up). */
    tier?: ModelTier;
    /** Epoch ms by which every model call must be done (see GeminiOptions.deadlineAt). */
    deadlineAt?: number;
  } = {},
): LlmProvider {
  if (env.LLM_PROVIDER === 'mock') return new MockProvider(mock);
  if (!env.GEMINI_API_KEY || !env.GEMINI_MODEL_SMART || !env.GEMINI_MODEL_FAST) {
    throw new Error('Gemini provider needs GEMINI_API_KEY, GEMINI_MODEL_SMART and GEMINI_MODEL_FAST');
  }
  return new GeminiProvider({
    apiKey: env.GEMINI_API_KEY,
    models: modelsFor({ smart: env.GEMINI_MODEL_SMART, fast: env.GEMINI_MODEL_FAST }, options.tier ?? 'smart'),
    ...(options.deadlineAt ? { deadlineAt: options.deadlineAt } : {}),
    ...(env.LLM_TIMEOUT_MS ? { timeoutMs: env.LLM_TIMEOUT_MS } : {}),
  });
}
