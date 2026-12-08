import { logEvent } from './audit.ts';
import { AppError } from './errors.ts';
import type { SupabaseClient } from './deps.ts';

export type ProjectRole = 'viewer' | 'analyst' | 'project_admin';

const RANK: Record<ProjectRole, number> = { viewer: 1, analyst: 2, project_admin: 3 };

export function roleAtLeast(role: ProjectRole | null, min: ProjectRole): boolean {
  return role !== null && RANK[role] >= RANK[min];
}

/** The user's effective role on a project (org owners/admins are project_admin), or null. */
export async function projectRoleOf(
  admin: SupabaseClient,
  userId: string,
  projectId: string,
): Promise<ProjectRole | null> {
  const { data, error } = await admin.rpc('project_role_for', { p_user_id: userId, p_project_id: projectId });
  if (error) throw new Error(`project_role_for failed: ${error.message}`);
  return (data as ProjectRole | null) ?? null;
}

/**
 * Throws `forbidden` unless the user has at least `min` on the project.
 * Denials are audited (WF-03 alerts on bursts of them). Returns the role.
 */
export async function requireProjectRole(
  admin: SupabaseClient,
  userId: string,
  projectId: string,
  min: ProjectRole,
): Promise<ProjectRole> {
  const role = await projectRoleOf(admin, userId, projectId);
  if (roleAtLeast(role, min)) return role as ProjectRole;
  await logEvent(admin, {
    action: 'permission.denied',
    actorId: userId,
    projectId: role === null ? null : projectId,
    entity: 'project',
    entityId: projectId,
    details: { required: min, actual: role },
  });
  throw new AppError('forbidden', role === null ? 'No access to this project' : `Requires ${min} role`);
}
