/**
 * Live smoke test against the real Gemini API. Runs only when GEMINI_API_KEY
 * and both model ids are set (`deno task test:live` with .env.local loaded).
 */
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { z } from '../deps.ts';
import { ReportSpec } from '../schemas.ts';
import { createProvider } from './index.ts';

const key = Deno.env.get('GEMINI_API_KEY');
const smart = Deno.env.get('GEMINI_MODEL_SMART');
const fast = Deno.env.get('GEMINI_MODEL_FAST');
const ignore = !key || !smart || !fast;

const env = () => ({
  LLM_PROVIDER: 'gemini' as const,
  GEMINI_API_KEY: key,
  GEMINI_MODEL_SMART: smart,
  GEMINI_MODEL_FAST: fast,
});

Deno.test({ name: 'live: fast model returns schema-valid JSON', ignore, sanitizeResources: false }, async () => {
  const Capital = z.strictObject({ city: z.string(), country: z.string() });
  const result = await createProvider(env()).generateJson({
    name: 'live.capital',
    schema: Capital,
    system: 'Answer with JSON only.',
    messages: [{ role: 'user', text: 'What is the capital of Türkiye?' }],
    model: 'fast',
    thinking: 'low',
  });
  assertEquals(result.data.city.toLowerCase(), 'ankara');
  assert(result.usage.totalTokens > 0);
  console.log(`fast: ${result.model} ${result.latencyMs} ms, ${result.usage.totalTokens} tokens`);
});

Deno.test({ name: 'live: smart model fills a ReportSpec', ignore, sanitizeResources: false }, async () => {
  const result = await createProvider(env()).generateJson({
    name: 'live.spec',
    schema: ReportSpec,
    system: [
      'You write PostgreSQL report specs. Table sales(sold_on date, region text, net_amount numeric).',
      'dataSourceId is 00000000-0000-4000-8000-000000000001. Block ids are lowercase snake_case.',
    ].join('\n'),
    messages: [{ role: 'user', text: 'Monthly net sales by region in 2026 as a line chart, plus the total as a KPI.' }],
    model: 'smart',
  });
  assert(result.data.blocks.length >= 1);
  console.log(
    `smart: ${result.model} ${result.latencyMs} ms, ${result.usage.totalTokens} tokens, attempts ${result.attempts}`,
  );
});
