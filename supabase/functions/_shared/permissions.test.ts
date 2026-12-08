import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { AppError } from './errors.ts';
import { requireProjectRole, roleAtLeast } from './permissions.ts';
import { fakeRpcClient } from './testing/fakes.ts';

Deno.test('role order is viewer < analyst < project_admin', () => {
  assertEquals(roleAtLeast('viewer', 'viewer'), true);
  assertEquals(roleAtLeast('viewer', 'analyst'), false);
  assertEquals(roleAtLeast('analyst', 'viewer'), true);
  assertEquals(roleAtLeast('project_admin', 'analyst'), true);
  assertEquals(roleAtLeast(null, 'viewer'), false);
});

Deno.test('requireProjectRole returns the role when sufficient, without auditing', async () => {
  const { client, calls } = fakeRpcClient(() => ({ data: 'analyst', error: null }));
  assertEquals(await requireProjectRole(client, 'u1', 'p1', 'analyst'), 'analyst');
  assertEquals(calls.map((c) => c.fn), ['project_role_for']);
});

Deno.test('a viewer asking for analyst is forbidden and the denial is audited', async () => {
  const { client, calls } = fakeRpcClient((fn) => ({ data: fn === 'project_role_for' ? 'viewer' : 1, error: null }));
  await assertRejects(() => requireProjectRole(client, 'u1', 'p1', 'analyst'), AppError, 'Requires analyst');
  const audit = calls.find((c) => c.fn === 'log_event');
  assertEquals(audit?.args.p_action, 'permission.denied');
  assertEquals(audit?.args.p_actor_id, 'u1');
  assertEquals(audit?.args.p_project_id, 'p1');
});

Deno.test('a non-member gets no project id in the audit row (no cross-org leak)', async () => {
  const { client, calls } = fakeRpcClient((fn) => ({ data: fn === 'project_role_for' ? null : 1, error: null }));
  await assertRejects(() => requireProjectRole(client, 'u1', 'p-other', 'viewer'), AppError, 'No access');
  assertEquals(calls.find((c) => c.fn === 'log_event')?.args.p_project_id, null);
});
