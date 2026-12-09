import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { AppError } from './errors.ts';
import { enforceRateLimit } from './rateLimit.ts';
import { fakeRpcClient } from './testing/fakes.ts';

const limits = { perMinute: 5, projectDailyCap: 100 };

Deno.test('within the limit passes the configured limits to the database', async () => {
  const { client, calls } = fakeRpcClient(() => ({ data: 'ok', error: null }));
  await enforceRateLimit(client, 'u1', 'p1', limits);
  assertEquals(calls[0]?.args, { p_user_id: 'u1', p_per_minute: 5, p_project_id: 'p1', p_project_daily_cap: 100 });
});

Deno.test('over the per-minute limit throws rate_limited (429)', async () => {
  const { client } = fakeRpcClient(() => ({ data: 'per_minute', error: null }));
  const error = await assertRejects(() => enforceRateLimit(client, 'u1', 'p1', limits), AppError);
  assertEquals([error.code, error.status], ['rate_limited', 429]);
});

Deno.test('a used-up project quota throws daily_cap_reached (429)', async () => {
  const { client } = fakeRpcClient(() => ({ data: 'daily_cap', error: null }));
  const error = await assertRejects(() => enforceRateLimit(client, 'u1', 'p1', limits), AppError);
  assertEquals([error.code, error.status], ['daily_cap_reached', 429]);
});
