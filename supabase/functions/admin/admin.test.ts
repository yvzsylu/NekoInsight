import { assert, assertEquals, assertThrows } from 'jsr:@std/assert@1';
import { postgres } from '../_shared/deps.ts';
import { AppError } from '../_shared/errors.ts';
import { assertMfa, assertOrgAdmin, assertSameOrg, checkInviteRole, checkOrgRoleChange, type Member } from './rules.ts';

const org = 'org-1';
const owner: Member = { id: 'o', orgId: org, orgRole: 'owner', isActive: true };
const admin: Member = { id: 'a', orgId: org, orgRole: 'admin', isActive: true };
const member: Member = { id: 'm', orgId: org, orgRole: 'member', isActive: true };

Deno.test('only active org admins and owners pass', () => {
  assertOrgAdmin(owner);
  assertOrgAdmin(admin);
  assertThrows(() => assertOrgAdmin(member), AppError, 'Only organization admins');
  assertThrows(() => assertOrgAdmin({ ...admin, isActive: false }), AppError);
  assertThrows(() => assertOrgAdmin(undefined), AppError);
});

Deno.test('MFA: aal2 required unless switched off', () => {
  assertMfa('aal2', true);
  assertMfa('aal1', false);
  assertThrows(() => assertMfa('aal1', true), AppError, 'aal2');
  assertThrows(() => assertMfa(undefined, true), AppError, 'aal2');
});

Deno.test('targets must be in the same organization', () => {
  assertSameOrg(admin, member);
  assertThrows(() => assertSameOrg(admin, { ...member, orgId: 'other' }), AppError, 'User not found');
  assertThrows(() => assertSameOrg(admin, undefined), AppError, 'User not found');
});

Deno.test('org role rules: no self change, owner role is for owners, keep one owner', () => {
  checkOrgRoleChange(admin, member, 'admin', 1);
  checkOrgRoleChange(owner, member, 'owner', 1);
  checkOrgRoleChange(owner, { ...owner, id: 'o2' }, 'member', 2);
  assertThrows(() => checkOrgRoleChange(admin, admin, 'member', 1), AppError, 'your own role');
  assertThrows(() => checkOrgRoleChange(admin, member, 'owner', 1), AppError, 'Only owners');
  assertThrows(() => checkOrgRoleChange(admin, owner, 'deactivated', 2), AppError, 'Only owners');
  assertThrows(
    () => checkOrgRoleChange({ ...owner, id: 'o2' }, owner, 'deactivated', 1),
    AppError,
    'at least one active owner',
  );
  checkInviteRole(admin, 'admin');
  assertThrows(() => checkInviteRole(admin, 'owner'), AppError, 'Only owners');
});

// --- HTTP: the served function (make up) ---------------------------------------
const dbUrl = Deno.env.get('SUPABASE_DB_URL');
const url = Deno.env.get('SUPABASE_URL');
const publishable = Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
const password = Deno.env.get('DEMO_PASSWORD');
const NEKO = 'a1b2c3d4-0001-4000-8000-000000000001';

async function signIn(email: string): Promise<string> {
  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: publishable!, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`sign-in failed for ${email}: ${res.status}`);
  return body.access_token as string;
}

async function call(token: string, body: unknown) {
  const res = await fetch(`${url}/functions/v1/admin`, {
    method: 'POST',
    headers: { apikey: publishable!, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: await res.json() };
}

Deno.test({
  name: 'HTTP: admin actions, audit actors, MFA and non-admin rejection',
  ignore: !(dbUrl && url && publishable && password),
  sanitizeResources: false,
  sanitizeOps: false,
}, async (t) => {
  const sql = postgres(dbUrl!, { max: 1, onnotice: () => {} });
  const email = `invitee-${crypto.randomUUID().slice(0, 8)}@demo.local`;
  const [adminRow] = await sql`select id from public.profiles where email = 'admin@demo.local'`;
  const adminId = adminRow!.id as string;
  let userId = '';
  const audits = (action: string, entity: string) =>
    sql`select actor_id, details from public.audit_log where action = ${action} and entity_id = ${entity} order by id`;
  try {
    const adminToken = await signIn('admin@demo.local');
    const analystToken = await signIn('analyst@demo.local');

    await t.step('non-admins are rejected and the denial is audited', async () => {
      const [analyst] = await sql`select id from public.profiles where email = 'analyst@demo.local'`;
      const before =
        await sql`select count(*)::int as n from public.audit_log where action = 'permission.denied' and actor_id = ${
          analyst!.id
        }`;
      const res = await call(analystToken, { action: 'invite_user', email });
      assertEquals(res.status, 403);
      const after =
        await sql`select count(*)::int as n from public.audit_log where action = 'permission.denied' and actor_id = ${
          analyst!.id
        }`;
      assertEquals(after[0]!.n, before[0]!.n + 1);
    });

    await t.step('MFA required: an aal1 admin session is rejected', async () => {
      await sql`update public.app_settings set value = 'true'::jsonb where key = 'require_admin_mfa'`;
      try {
        const res = await call(adminToken, { action: 'invite_user', email });
        assertEquals(res.status, 403);
        assert(String(res.json.error?.message ?? res.json.message ?? JSON.stringify(res.json)).includes('aal2'));
      } finally {
        await sql`update public.app_settings set value = 'false'::jsonb where key = 'require_admin_mfa'`;
      }
    });

    await t.step('invite creates the auth user and a profile in the org; a second invite conflicts', async () => {
      const res = await call(adminToken, { action: 'invite_user', email, fullName: 'Davetli Kullanıcı' });
      assertEquals(res.status, 200, JSON.stringify(res.json));
      userId = res.json.userId;
      const [profile] = await sql`select p.org_role, p.is_active, p.org_id = a.org_id as same_org
        from public.profiles p, public.profiles a where p.id = ${userId} and a.id = ${adminId}`;
      assertEquals(profile, { org_role: 'member', is_active: true, same_org: true });
      assertEquals((await audits('admin.invite_user', userId)).length, 1);
      assertEquals((await call(adminToken, { action: 'invite_user', email })).status, 409);
    });

    await t.step('set org role: trigger audit row carries the acting admin', async () => {
      const res = await call(adminToken, { action: 'set_org_role', userId, orgRole: 'admin' });
      assertEquals(res.status, 200, JSON.stringify(res.json));
      const rows = await audits('member.org_role_change', userId);
      assertEquals(rows.at(-1)?.actor_id, adminId);
      assertEquals(
        (await call(adminToken, { action: 'set_org_role', userId: adminId, orgRole: 'member' })).status,
        400,
      );
      await call(adminToken, { action: 'set_org_role', userId, orgRole: 'member' });
    });

    await t.step('grant and revoke a project role', async () => {
      const grant = await call(adminToken, { action: 'grant_project_role', userId, projectId: NEKO, role: 'viewer' });
      assertEquals(grant.status, 200, JSON.stringify(grant.json));
      const [m] = await sql`select role from public.project_members where project_id = ${NEKO} and user_id = ${userId}`;
      assertEquals(m?.role, 'viewer');
      assertEquals((await audits('member.project_role_insert', userId)).at(-1)?.actor_id, adminId);
      const unknown = await call(adminToken, {
        action: 'grant_project_role',
        userId,
        projectId: crypto.randomUUID(),
        role: 'viewer',
      });
      assertEquals(unknown.status, 404);
      assertEquals((await call(adminToken, { action: 'revoke_project_role', userId, projectId: NEKO })).status, 200);
      assertEquals((await call(adminToken, { action: 'revoke_project_role', userId, projectId: NEKO })).status, 404);
    });

    await t.step('deactivate: profile inactive, auth user banned, audited', async () => {
      const res = await call(adminToken, { action: 'deactivate_user', userId });
      assertEquals(res.status, 200, JSON.stringify(res.json));
      const [row] = await sql`select p.is_active, u.banned_until > now() as banned
        from public.profiles p join auth.users u on u.id = p.id where p.id = ${userId}`;
      assertEquals(row, { is_active: false, banned: true });
      assertEquals((await audits('admin.deactivate_user', userId)).at(-1)?.actor_id, adminId);
      assertEquals((await call(adminToken, { action: 'deactivate_user', userId })).status, 409);
      assertEquals(
        (await call(adminToken, { action: 'grant_project_role', userId, projectId: NEKO, role: 'viewer' })).status,
        409,
      );
    });
  } finally {
    await sql`update public.app_settings set value = 'false'::jsonb where key = 'require_admin_mfa'`;
    if (userId) await sql`delete from auth.users where id = ${userId}`;
    await sql.end();
  }
});
