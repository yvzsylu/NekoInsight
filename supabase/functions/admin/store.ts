import type { Sql, TransactionSql } from '../_shared/deps.ts';
import type { Member, OrgRole } from './rules.ts';

type Tx = TransactionSql;

export async function loadMember(pool: Sql | Tx, userId: string): Promise<Member | undefined> {
  const [row] = await pool`select id, org_id, org_role, is_active from public.profiles where id = ${userId}`;
  return row ? { id: row.id, orgId: row.org_id, orgRole: row.org_role, isActive: row.is_active } : undefined;
}

export async function adminMfaRequired(pool: Sql): Promise<boolean> {
  const [row] = await pool`select value from public.app_settings where key = 'require_admin_mfa'`;
  return row?.value !== false;
}

export async function activeOwners(pool: Sql | Tx, orgId: string): Promise<number> {
  const [row] = await pool`select count(*)::int as n from public.profiles
    where org_id = ${orgId} and org_role = 'owner' and is_active`;
  return row!.n as number;
}

/**
 * Runs a change as the acting user: `auth.uid()` inside the transaction is the actor,
 * so the audit triggers on profiles and project_members record who did it.
 */
export async function asActor<T>(pool: Sql, actorId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return await pool.begin(async (tx: Tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: actorId, role: 'authenticated' })}, true)`;
    return await fn(tx);
  }) as T;
}

export async function projectOrg(pool: Sql, projectId: string): Promise<string | undefined> {
  const [row] = await pool`select org_id from public.projects where id = ${projectId}`;
  return row?.org_id as string | undefined;
}

export async function createProfile(
  pool: Sql,
  actorId: string,
  profile: { id: string; orgId: string; email: string; fullName: string | null; orgRole: OrgRole },
): Promise<void> {
  await asActor(pool, actorId, async (tx) => {
    await tx`insert into public.profiles (id, org_id, email, full_name, org_role)
      values (${profile.id}, ${profile.orgId}, ${profile.email}, ${profile.fullName}, ${profile.orgRole})`;
  });
}

/** An auth user or profile with this email exists (GoTrue re-sends invites to unconfirmed users instead of failing). */
export async function emailTaken(pool: Sql, email: string): Promise<boolean> {
  const [row] = await pool`select exists (select 1 from auth.users where lower(email) = ${email})
    or exists (select 1 from public.profiles where lower(email) = ${email}) as taken`;
  return row!.taken as boolean;
}
