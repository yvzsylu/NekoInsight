/** The admin actions. Authorization (org admin + MFA) happens before; target rules here. */
import { AppError } from '../_shared/errors.ts';
import type { Sql, SupabaseClient } from '../_shared/deps.ts';
import type { AdminRequest } from '../_shared/schemas.ts';
import { assertSameOrg, checkInviteRole, checkOrgRoleChange, type Member } from './rules.ts';
import { activeOwners, asActor, createProfile, emailTaken, loadMember, projectOrg } from './store.ts';

export interface AdminDeps {
  pool: Sql;
  auth: SupabaseClient['auth']['admin'];
  redirectTo: string;
}

export interface ActionResult {
  body: Record<string, unknown>;
  /** Extra audit details (role changes are also recorded by the database triggers). */
  audit: { entity: string; entityId: string; projectId?: string; details: Record<string, unknown> };
}

type Of<A extends AdminRequest['action']> = Extract<AdminRequest, { action: A }>;

export async function inviteUser(deps: AdminDeps, actor: Member, req: Of<'invite_user'>): Promise<ActionResult> {
  checkInviteRole(actor, req.orgRole);
  const email = req.email.toLowerCase();
  if (await emailTaken(deps.pool, email)) throw new AppError('conflict', 'A user with this email already exists');
  const { data, error } = await deps.auth.inviteUserByEmail(email, {
    data: req.fullName ? { full_name: req.fullName } : {},
    redirectTo: deps.redirectTo,
  });
  if (error || !data.user) {
    if (error?.code === 'email_exists' || error?.code === 'user_already_exists' || error?.status === 422) {
      throw new AppError('conflict', 'A user with this email already exists');
    }
    throw new Error(`invite failed: ${error?.code ?? 'no user'}`);
  }
  try {
    await createProfile(deps.pool, actor.id, {
      id: data.user.id,
      orgId: actor.orgId,
      email,
      fullName: req.fullName ?? null,
      orgRole: req.orgRole,
    });
  } catch (cause) {
    // Keep auth and profiles consistent: an invited user without a profile could never use the app.
    await deps.auth.deleteUser(data.user.id);
    throw cause;
  }
  return {
    body: { userId: data.user.id, email, orgRole: req.orgRole },
    audit: { entity: 'profile', entityId: data.user.id, details: { email, orgRole: req.orgRole } },
  };
}

export async function setOrgRole(deps: AdminDeps, actor: Member, req: Of<'set_org_role'>): Promise<ActionResult> {
  const target = await loadMember(deps.pool, req.userId);
  assertSameOrg(actor, target);
  checkOrgRoleChange(actor, target, req.orgRole, await activeOwners(deps.pool, actor.orgId));
  await asActor(
    deps.pool,
    actor.id,
    (tx) => tx`update public.profiles set org_role = ${req.orgRole} where id = ${req.userId}`,
  );
  return {
    body: { userId: req.userId, orgRole: req.orgRole },
    audit: { entity: 'profile', entityId: req.userId, details: { from: target.orgRole, to: req.orgRole } },
  };
}

async function assertProjectInOrg(deps: AdminDeps, actor: Member, projectId: string): Promise<void> {
  if ((await projectOrg(deps.pool, projectId)) !== actor.orgId) throw new AppError('not_found', 'Project not found');
}

export async function grantProjectRole(
  deps: AdminDeps,
  actor: Member,
  req: Of<'grant_project_role'>,
): Promise<ActionResult> {
  const target = await loadMember(deps.pool, req.userId);
  assertSameOrg(actor, target);
  if (!target.isActive) throw new AppError('conflict', 'This user is deactivated');
  await assertProjectInOrg(deps, actor, req.projectId);
  const [before] = await deps.pool`select role from public.project_members
    where project_id = ${req.projectId} and user_id = ${req.userId}`;
  await asActor(deps.pool, actor.id, (tx) =>
    tx`insert into public.project_members (project_id, user_id, role)
      values (${req.projectId}, ${req.userId}, ${req.role})
      on conflict (project_id, user_id) do update set role = excluded.role
      where project_members.role is distinct from excluded.role`);
  return {
    body: { userId: req.userId, projectId: req.projectId, role: req.role },
    audit: {
      entity: 'project_member',
      entityId: req.userId,
      projectId: req.projectId,
      details: { from: before?.role ?? null, to: req.role },
    },
  };
}

export async function revokeProjectRole(
  deps: AdminDeps,
  actor: Member,
  req: Of<'revoke_project_role'>,
): Promise<ActionResult> {
  const target = await loadMember(deps.pool, req.userId);
  assertSameOrg(actor, target);
  await assertProjectInOrg(deps, actor, req.projectId);
  const removed = await asActor(
    deps.pool,
    actor.id,
    (tx) =>
      tx`delete from public.project_members where project_id = ${req.projectId} and user_id = ${req.userId} returning role`,
  );
  if (removed.length === 0) throw new AppError('not_found', 'This user has no role on the project');
  return {
    body: { userId: req.userId, projectId: req.projectId, revoked: true },
    audit: {
      entity: 'project_member',
      entityId: req.userId,
      projectId: req.projectId,
      details: { from: removed[0]!.role },
    },
  };
}

export async function deactivateUser(
  deps: AdminDeps,
  actor: Member,
  req: Of<'deactivate_user'>,
): Promise<ActionResult> {
  const target = await loadMember(deps.pool, req.userId);
  assertSameOrg(actor, target);
  checkOrgRoleChange(actor, target, 'deactivated', await activeOwners(deps.pool, actor.orgId));
  if (!target.isActive) throw new AppError('conflict', 'This user is already deactivated');
  // Profile first: every permission helper checks is_active, so access ends even before tokens expire.
  const schedules = await asActor(deps.pool, actor.id, async (tx) => {
    await tx`update public.profiles set is_active = false where id = ${req.userId}`;
    return await tx`update public.report_schedules set active = false where owner_id = ${req.userId} and active returning id`;
  });
  const { error } = await deps.auth.updateUserById(req.userId, { ban_duration: '876000h' });
  if (error) throw new Error(`ban failed: ${error.code ?? error.status}`);
  return {
    body: { userId: req.userId, deactivated: true },
    audit: { entity: 'profile', entityId: req.userId, details: { schedulesPaused: schedules.length } },
  };
}

export function runAction(deps: AdminDeps, actor: Member, req: AdminRequest): Promise<ActionResult> {
  switch (req.action) {
    case 'invite_user':
      return inviteUser(deps, actor, req);
    case 'set_org_role':
      return setOrgRole(deps, actor, req);
    case 'grant_project_role':
      return grantProjectRole(deps, actor, req);
    case 'revoke_project_role':
      return revokeProjectRole(deps, actor, req);
    case 'deactivate_user':
      return deactivateUser(deps, actor, req);
  }
}
