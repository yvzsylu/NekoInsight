/** Role helpers shared by navigation and page guards. Mirrors public.project_role(). */
export type ProjectRole = 'viewer' | 'analyst' | 'project_admin';
export type OrgRole = 'member' | 'admin' | 'owner';

const RANK: Record<ProjectRole, number> = { viewer: 1, analyst: 2, project_admin: 3 };

export function roleAtLeast(role: ProjectRole | null, min: ProjectRole): boolean {
  return role !== null && RANK[role] >= RANK[min];
}

export const isOrgAdmin = (orgRole: OrgRole) => orgRole === 'admin' || orgRole === 'owner';

/** Org admins act as project admins on every project of their organization. */
export function effectiveRole(orgRole: OrgRole, membership: ProjectRole | null): ProjectRole | null {
  return isOrgAdmin(orgRole) ? 'project_admin' : membership;
}
