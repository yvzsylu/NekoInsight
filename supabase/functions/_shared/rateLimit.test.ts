import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { AppError } from './errors.ts';
import { admitAiRequest } from './rateLimit.ts';
import { fakeRpcClient } from './testing/fakes.ts';

Deno.test('passes the limits to the database and returns the smart tier while the budget lasts', async () => {
  const { client, calls } = fakeRpcClient(() => ({ data: 'smart', error: null }));
  assertEquals(await admitAiRequest(client, 'u1', 'p1', { perMinute: 5, smartDailyBudget: 20 }), 'smart');
  assertEquals(calls[0]?.args, { p_user_id: 'u1', p_per_minute: 5, p_project_id: 'p1', p_smart_daily_budget: 20 });
});

Deno.test('a used-up smart budget switches to the fast tier instead of failing', async () => {
  const { client } = fakeRpcClient(() => ({ data: 'fast', error: null }));
  assertEquals(await admitAiRequest(client, 'u1', 'p1', { perMinute: 5, smartDailyBudget: 20 }), 'fast');
});

Deno.test('no budget is sent as null', async () => {
  const { client, calls } = fakeRpcClient(() => ({ data: 'smart', error: null }));
  await admitAiRequest(client, 'u1', 'p1', { perMinute: 5 });
  assertEquals(calls[0]?.args?.p_smart_daily_budget, null);
});

Deno.test('over the per-minute limit throws rate_limited (429)', async () => {
  const { client } = fakeRpcClient(() => ({ data: 'per_minute', error: null }));
  const error = await assertRejects(() => admitAiRequest(client, 'u1', 'p1', { perMinute: 5 }), AppError);
  assertEquals([error.code, error.status], ['rate_limited', 429]);
});
