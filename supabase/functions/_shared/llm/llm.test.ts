import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { ApiError, z } from '../deps.ts';
import { ReportSpec } from '../schemas.ts';
import { GeminiProvider, type GenerateContentFn } from './gemini.ts';
import { createProvider, fixtureKeyOf, LlmOutputError, LlmUnavailableError, MockProvider, modelsFor } from './index.ts';
import { toResponseSchema } from './json-schema.ts';
import { backoffMs, rateLimitDelayMs } from './retry.ts';

const Answer = z.strictObject({ answer: z.string().min(1), count: z.number().int() });
const request = {
  name: 'test.answer',
  schema: Answer,
  system: 'Return JSON.',
  messages: [{ role: 'user' as const, text: 'How many?' }],
  model: 'smart' as const,
};
const noSleep = { sleep: () => Promise.resolve(), random: () => 0.5 };

function scripted(steps: Array<string | Error>): { fn: GenerateContentFn; seen: Parameters<GenerateContentFn>[0][] } {
  const seen: Parameters<GenerateContentFn>[0][] = [];
  const fn: GenerateContentFn = (params) => {
    seen.push(structuredClone({ ...params, config: { ...params.config, abortSignal: undefined } }));
    const step = steps.shift();
    if (step === undefined) throw new Error('script exhausted');
    if (step instanceof Error) return Promise.reject(step);
    return Promise.resolve({
      text: step,
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, thoughtsTokenCount: 2, totalTokenCount: 17 },
    });
  };
  return { fn, seen };
}

const gemini = (fn: GenerateContentFn) =>
  new GeminiProvider({
    apiKey: 'test',
    models: { smart: 'model-smart', fast: 'model-fast' },
    generateContent: fn,
    retry: noSleep,
  });

Deno.test('gemini: structured output config, model tier and token capture', async () => {
  const { fn, seen } = scripted(['{"answer":"ok","count":3}']);
  const result = await gemini(fn).generateJson(request);
  assertEquals(result.data, { answer: 'ok', count: 3 });
  assertEquals(result.model, 'model-smart');
  assertEquals(result.usage, { inputTokens: 10, outputTokens: 7, totalTokens: 17 });
  assertEquals(result.attempts, 1);
  assertEquals(seen[0]?.config.responseMimeType, 'application/json');
  assertEquals(seen[0]?.config.systemInstruction, 'Return JSON.');
  assertEquals((seen[0]?.config.responseJsonSchema as { required: string[] }).required, ['answer', 'count']);
});

Deno.test('gemini: thinking low is sent only when requested', async () => {
  const { fn, seen } = scripted(['{"answer":"a","count":1}', '{"answer":"b","count":2}']);
  await gemini(fn).generateJson({ ...request, thinking: 'low' });
  await gemini(fn).generateJson(request);
  assertEquals(seen[0]?.config.thinkingConfig, { thinkingLevel: 'LOW' });
  assertEquals(seen[1]?.config.thinkingConfig, undefined);
});

Deno.test('rate-limit delay honours RetryInfo, capped, with a 5 s floor', () => {
  assertEquals(rateLimitDelayMs('{"error":{"details":[{"retryDelay": "12s"}]}}', 100), 12_250);
  assertEquals(rateLimitDelayMs('{"retryDelay":"90s"}', 100), 30_000);
  assertEquals(rateLimitDelayMs('quota exceeded', 100), 5_000);
  assertEquals(rateLimitDelayMs('quota exceeded', 8_000), 8_000);
});

Deno.test('gemini: retries 503 and 429 with backoff on a model without fallback, then succeeds', async () => {
  const sleeps: number[] = [];
  const { fn } = scripted([
    new ApiError({ message: 'unavailable', status: 503 }),
    new ApiError({ message: 'quota', status: 429 }),
    '{"answer":"ok","count":1}',
  ]);
  const provider = new GeminiProvider({
    apiKey: 'test',
    models: { smart: 's', fast: 'f' },
    generateContent: fn,
    retry: { sleep: (ms) => (sleeps.push(ms), Promise.resolve()), random: () => 1 },
  });
  const result = await provider.generateJson({ ...request, model: 'fast' });
  assertEquals(result.attempts, 3);
  assertEquals(sleeps, [600, 5_000]); // 503 → backoff, 429 → rate-limit floor
});

Deno.test('gemini: an overloaded smart model switches to the fast model at once and is skipped for a while', async () => {
  GeminiProvider.skipUntil.clear();
  const sleeps: number[] = [];
  let clock = 0;
  const { fn, seen } = scripted([
    new ApiError({ message: 'This model is currently experiencing high demand', status: 503 }),
    '{"answer":"fast","count":1}',
    '{"answer":"fast again","count":2}',
    '{"answer":"smart is back","count":3}',
  ]);
  const provider = new GeminiProvider({
    apiKey: 'test',
    models: { smart: 'model-smart', fast: 'model-fast' },
    generateContent: fn,
    retry: { sleep: (ms) => (sleeps.push(ms), Promise.resolve()), random: () => 0.5 },
    now: () => clock,
  });
  const first = await provider.generateJson(request);
  assertEquals([first.model, first.attempts, sleeps.length], ['model-fast', 1, 0]);
  clock += 60_000; // still overloaded: the next question goes straight to the fast model
  assertEquals((await provider.generateJson(request)).model, 'model-fast');
  clock += 3 * 60_000; // after the skip window the smart model is tried again
  assertEquals((await provider.generateJson(request)).model, 'model-smart');
  assertEquals(seen.map((s) => s.model), ['model-smart', 'model-fast', 'model-fast', 'model-smart']);
  GeminiProvider.skipUntil.clear();
});

Deno.test('gemini: non-retryable errors fail immediately as unavailable', async () => {
  const { fn, seen } = scripted([new ApiError({ message: 'bad key', status: 400 })]);
  await assertRejects(() => gemini(fn).generateJson(request), LlmUnavailableError, 'HTTP 400');
  assertEquals(seen.length, 1);
});

Deno.test('gemini: a timeout is retried and reported as timeout when it persists', async () => {
  const timeout = () => new DOMException('timed out', 'TimeoutError');
  GeminiProvider.skipUntil.clear();
  const { fn, seen } = scripted([timeout(), timeout(), timeout(), timeout(), timeout()]);
  await assertRejects(() => gemini(fn).generateJson(request), LlmUnavailableError, 'timeout');
  // A slow smart model hands over to the fast model, which gets its own attempts.
  assertEquals(seen.map((s) => s.model), ['model-smart', 'model-fast', 'model-fast', 'model-fast', 'model-fast']);
  GeminiProvider.skipUntil.clear();
});

Deno.test('gemini: a call is not started or retried past the deadline', async () => {
  let clock = 0;
  const slow: GenerateContentFn = () => {
    clock += 50_000; // the call used 50 s, then timed out
    return Promise.reject(new DOMException('timed out', 'TimeoutError'));
  };
  const calls: number[] = [];
  const provider = new GeminiProvider({
    apiKey: 'test',
    models: { smart: 'model-smart', fast: 'model-fast' },
    generateContent: (params) => (calls.push(clock), slow(params)),
    retry: noSleep,
    now: () => clock,
    deadlineAt: 80_000,
  });
  await assertRejects(() => provider.generateJson(request), LlmUnavailableError, 'no time left');
  assertEquals(calls, [0, 50_000]); // the second call ran past the deadline: no third one

  const late = new GeminiProvider({
    apiKey: 'test',
    models: { smart: 'model-smart', fast: 'model-fast' },
    generateContent: () => Promise.reject(new Error('must not be called')),
    retry: noSleep,
    now: () => 119_000,
    deadlineAt: 120_000,
  });
  await assertRejects(() => late.generateJson(request), LlmUnavailableError, 'time budget used up');
});

Deno.test('gemini: invalid JSON gets a correction turn and is fixed', async () => {
  const { fn, seen } = scripted(['{"answer":"","count":1.5}', '{"answer":"fixed","count":2}']);
  const result = await gemini(fn).generateJson(request);
  assertEquals(result.data.answer, 'fixed');
  assertEquals(result.usage.totalTokens, 34);
  const second = seen[1]?.contents ?? [];
  assertEquals(second.length, 3);
  assertEquals(second[1]?.role, 'model');
  assertEquals(second[2]?.parts[0]?.text.includes('did not match'), true);
});

Deno.test('gemini: output that never validates raises LlmOutputError', async () => {
  const { fn } = scripted(['nope', '{}', '[]', '{"answer":""}']);
  await assertRejects(() => gemini(fn).generateJson(request), LlmOutputError);
});

Deno.test('gemini: a daily quota on the smart model falls back to the fast model at once', async () => {
  GeminiProvider.skipUntil.clear();
  const daily = () =>
    new ApiError({
      message: '{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier","retryDelay":"28066s"}',
      status: 429,
    });
  const sleeps: number[] = [];
  let clock = 1_000;
  const { fn, seen } = scripted([daily(), '{"answer":"from fast","count":1}', '{"answer":"again","count":2}']);
  const provider = new GeminiProvider({
    apiKey: 'test',
    models: { smart: 'model-smart', fast: 'model-fast' },
    generateContent: fn,
    retry: { sleep: (ms) => (sleeps.push(ms), Promise.resolve()), random: () => 0.5 },
    now: () => clock,
  });
  const first = await provider.generateJson(request);
  assertEquals([first.model, first.attempts, sleeps.length], ['model-fast', 1, 0]);
  clock += 60_000; // within the skip window: go straight to the fast model
  const second = await provider.generateJson(request);
  assertEquals(second.model, 'model-fast');
  assertEquals(seen.map((s) => s.model), ['model-smart', 'model-fast', 'model-fast']);
  GeminiProvider.skipUntil.clear();
});

Deno.test('a daily quota on the fast model has no fallback and fails as unavailable', async () => {
  GeminiProvider.skipUntil.clear();
  const daily = () => new ApiError({ message: 'GenerateRequestsPerDayPerProjectPerModel', status: 429 });
  const { fn, seen } = scripted([daily(), daily(), daily()]);
  const provider = new GeminiProvider({
    apiKey: 'test',
    models: { smart: 's', fast: 'f' },
    generateContent: fn,
    retry: noSleep,
  });
  await assertRejects(() => provider.generateJson({ ...request, model: 'fast' }), LlmUnavailableError, 'HTTP 429');
  assertEquals(seen.length, 1); // retrying a used-up daily quota is pointless
});

Deno.test('backoff is capped and jittered', () => {
  const policy = { baseDelayMs: 600, maxDelayMs: 8_000, random: () => 1 };
  assertEquals(backoffMs(1, policy), 600);
  assertEquals(backoffMs(10, policy), 8_000);
  assertEquals(backoffMs(3, { ...policy, random: () => 0 }), 0);
});

Deno.test('response schema keeps only Gemini-supported keywords', () => {
  const schema = toResponseSchema(ReportSpec);
  const keywords = new Set<string>();
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (node === null || typeof node !== 'object') return;
    for (const [key, value] of Object.entries(node)) {
      if (key === 'properties' || key === '$defs') {
        Object.values(value as Record<string, unknown>).forEach(walk);
      } else {
        keywords.add(key);
        walk(value);
      }
    }
  };
  walk(schema);
  for (const banned of ['pattern', 'minLength', 'maxItems', 'format', 'minimum', 'oneOf', 'const', '$schema']) {
    assertEquals(keywords.has(banned), false, banned);
  }
  assertEquals(keywords.has('anyOf'), true);
  assertEquals((schema as { required: string[] }).required.includes('blocks'), true);
});

Deno.test('mock: fixture keyed by prompt hash is returned and validated', async () => {
  const key = await fixtureKeyOf(request);
  const provider = new MockProvider({ fixtures: { [key]: { answer: 'fixture', count: 7 } } });
  const result = await provider.generateJson(request);
  assertEquals(result.data, { answer: 'fixture', count: 7 });
  assertEquals(result.model, 'mock-smart');
  assertEquals(provider.calls, [{ name: 'test.answer', key }]);
});

Deno.test('mock: fixtureKey makes the key independent of the prompt text', async () => {
  const a = await fixtureKeyOf({ ...request, fixtureKey: 'q1' });
  const b = await fixtureKeyOf({ ...request, system: 'Different date', fixtureKey: 'q1' });
  const c = await fixtureKeyOf({ ...request, system: 'Different date' });
  assertEquals(a, b);
  assertEquals(a === c, false);
  assertEquals(a.startsWith('test.answer:'), true);
});

Deno.test('mock: responder fallback, missing fixture and invalid fixture', async () => {
  const provider = new MockProvider({ responders: { 'test.answer': () => ({ answer: 'derived', count: 1 }) } });
  assertEquals((await provider.generateJson(request)).data.answer, 'derived');
  await assertRejects(() => new MockProvider().generateJson(request), Error, 'no fixture');
  const bad = new MockProvider({ responders: { 'test.answer': () => ({ answer: 1 }) } });
  await assertRejects(() => bad.generateJson(request), LlmOutputError);
});

Deno.test('createProvider selects by LLM_PROVIDER and requires Gemini settings', () => {
  assertEquals(createProvider({ LLM_PROVIDER: 'mock' }) instanceof MockProvider, true);
  const gem = createProvider({
    LLM_PROVIDER: 'gemini',
    GEMINI_API_KEY: 'k',
    GEMINI_MODEL_SMART: 's',
    GEMINI_MODEL_FAST: 'f',
  });
  assertEquals(gem instanceof GeminiProvider, true);
  let threw = false;
  try {
    createProvider({ LLM_PROVIDER: 'gemini' });
  } catch {
    threw = true;
  }
  assertEquals(threw, true);
});

Deno.test('a used-up smart budget runs smart-tier calls on the fast model', () => {
  const models = { smart: 'model-smart', fast: 'model-fast' };
  assertEquals(modelsFor(models, 'smart'), models);
  assertEquals(modelsFor(models, 'fast'), { smart: 'model-fast', fast: 'model-fast' });
});
