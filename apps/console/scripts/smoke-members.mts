/**
 * Members and permissions against the running stack: the org owner invites a user, grants and
 * changes a project role, revokes it and deactivates the user; every change must be in the audit
 * log with the owner as actor. Non-admins get the forbidden state on /members.
 * Usage: DEMO_PASSWORD=… node --env-file=.env.local scripts/smoke-members.mts
 */
import { createServerClient } from '@supabase/ssr';

const base = process.env.CONSOLE_URL ?? 'http://localhost:3000';
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const password = process.env.DEMO_PASSWORD!;
if (!url || !key || !password) throw new Error('Supabase URL, publishable key and DEMO_PASSWORD are required');

async function signIn(email: string) {
  const jar = new Map<string, string>();
  const client = createServerClient(url, key, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) throw new Error(`${email}: sign-in failed`);
  const admin = (body: unknown) =>
    fetch(`${url}/functions/v1/admin`, {
      method: 'POST',
      headers: { authorization: `Bearer ${data.session!.access_token}`, apikey: key, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  return { client, userId: data.user.id, admin, cookie: () => [...jar].map(([n, v]) => `${n}=${v}`).join('; ') };
}

const failures: string[] = [];
const check = (ok: boolean, message: string) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${message}`);
  if (!ok) failures.push(message);
};

const owner = await signIn('admin@demo.local');
const analyst = await signIn('analyst@demo.local');
const { data: project } = await owner.client.from('projects').select('id').eq('name', 'Neko Parts').single();
const projectId = project!.id as string;
const since = new Date().toISOString();

const page = await (await fetch(`${base}/members`, { headers: { cookie: owner.cookie() } })).text();
check(page.includes('>Organizasyon üyeleri<') && page.includes('analyst@demo.local'), 'owner sees the members page with the org members');
const denied = await (await fetch(`${base}/members`, { headers: { cookie: analyst.cookie() } })).text();
check(denied.includes('>Bu sayfayı görme yetkiniz yok.</p>') && !denied.includes('analyst@demo.local</p>'), 'analyst gets the forbidden state');
const analystCall = await analyst.admin({ action: 'invite_user', email: 'x@demo.local' });
check(analystCall.status === 403, `analyst cannot call the admin function (${analystCall.status})`);

const email = `smoke-${Date.now()}@demo.local`;
const invite = await owner.admin({ action: 'invite_user', email, fullName: 'Deneme Kullanıcı', orgRole: 'member' });
const invited = await invite.json() as { userId?: string };
check(invite.status === 200 && Boolean(invited.userId), `invited ${email} (${invite.status})`);
const userId = invited.userId!;

const steps: Array<[string, unknown]> = [
  ['grant viewer', { action: 'grant_project_role', userId, projectId, role: 'viewer' }],
  ['change to analyst', { action: 'grant_project_role', userId, projectId, role: 'analyst' }],
  ['revoke', { action: 'revoke_project_role', userId, projectId }],
  ['org role admin', { action: 'set_org_role', userId, orgRole: 'admin' }],
  ['org role member', { action: 'set_org_role', userId, orgRole: 'member' }],
  ['deactivate', { action: 'deactivate_user', userId }],
];
for (const [label, body] of steps) {
  const res = await owner.admin(body);
  check(res.status === 200, `${label} → ${res.status}`);
}
const lastOwner = await owner.admin({ action: 'set_org_role', userId: owner.userId, orgRole: 'member' });
check(lastOwner.status === 400 || lastOwner.status === 409, `changing your own role is refused (${lastOwner.status})`);

const { data: audit } = await owner.client.from('audit_log').select('action, actor_id, project_id, entity_id, details')
  .gte('at', since).order('id');
const forUser = (audit ?? []).filter((a) => a.entity_id === userId || (a.details as { user_id?: string } | null)?.user_id === userId);
console.log(`     audit: ${forUser.map((a) => a.action).join(', ')}`);
for (const action of ['member.project_role_insert', 'member.project_role_update', 'member.project_role_delete', 'member.org_role_change']) {
  const row = forUser.find((a) => a.action === action);
  check(row?.actor_id === owner.userId, `${action} audited with the owner as actor`);
  if (action.startsWith('member.project_role')) check(row?.project_id === projectId, `${action} carries the project`);
}
check(forUser.some((a) => a.action.includes('invite')) && forUser.some((a) => a.action.includes('deactivate')), 'invite and deactivate audited');

const { data: profile } = await owner.client.from('profiles').select('is_active').eq('id', userId).single();
check(profile?.is_active === false, 'invited user is deactivated');

console.log(failures.length === 0 ? '\nmembers checks passed' : `\n${failures.length} check(s) failed`);
process.exit(failures.length === 0 ? 0 : 1);
