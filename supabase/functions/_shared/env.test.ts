import { assertEquals, assertThrows } from 'jsr:@std/assert@1';
import { loadEnv } from './env.ts';

const base = { SUPABASE_URL: 'http://127.0.0.1:54321', SUPABASE_DB_URL: 'postgresql://postgres:x@db:5432/postgres' };

Deno.test('mock provider needs no Gemini settings and gets defaults', () => {
  const env = loadEnv({ ...base, LLM_PROVIDER: 'mock' });
  assertEquals(env.LLM_PROVIDER, 'mock');
  assertEquals(env.AI_RATE_LIMIT_PER_MINUTE, 10);
  assertEquals(env.AI_SMART_DAILY_BUDGET, 20);
  assertEquals(env.QUERY_TIMEOUT_MS, 8000);
  assertEquals(env.CONSOLE_ORIGIN, 'http://localhost:3000');
});

Deno.test('gemini provider requires key and both model ids, naming only the variables', () => {
  const error = assertThrows(() => loadEnv({ ...base, LLM_PROVIDER: 'gemini', GEMINI_API_KEY: 'secret-value-123' }));
  const message = (error as Error).message;
  assertEquals(message.includes('GEMINI_MODEL_SMART'), true);
  assertEquals(message.includes('GEMINI_MODEL_FAST'), true);
  assertEquals(message.includes('secret-value-123'), false);
});

Deno.test('empty values count as unset', () => {
  const env = loadEnv({ ...base, LLM_PROVIDER: 'mock', GEMINI_API_KEY: '', GEMINI_MODEL_SMART: '', QUERY_ROW_CAP: '' });
  assertEquals(env.GEMINI_API_KEY, undefined);
  assertEquals(env.QUERY_ROW_CAP, 1000);
  assertThrows(() => loadEnv({ ...base, LLM_PROVIDER: 'mock', SUPABASE_DB_URL: '' }));
});

Deno.test('numeric settings are coerced and bounded', () => {
  assertEquals(loadEnv({ ...base, LLM_PROVIDER: 'mock', QUERY_ROW_CAP: '500' }).QUERY_ROW_CAP, 500);
  assertThrows(() => loadEnv({ ...base, LLM_PROVIDER: 'mock', QUERY_TIMEOUT_MS: '999999' }));
});

Deno.test('missing database URL fails fast', () => {
  assertThrows(() => loadEnv({ SUPABASE_URL: base.SUPABASE_URL, LLM_PROVIDER: 'mock' }), Error, 'SUPABASE_DB_URL');
});
