import type { OrgRole, ProjectRole } from '@/lib/roles';

export interface Member {
  id: string;
  email: string;
  fullName: string | null;
  orgRole: OrgRole;
  isActive: boolean;
}

export interface ProjectRef {
  id: string;
  name: string;
}

/** userId → projectId → role. */
export type RoleMatrix = Map<string, Map<string, ProjectRole>>;

export function buildMatrix(memberships: Array<{ user_id: string; project_id: string; role: ProjectRole }>): RoleMatrix {
  const matrix: RoleMatrix = new Map();
  for (const m of memberships) {
    const row = matrix.get(m.user_id) ?? new Map<string, ProjectRole>();
    row.set(m.project_id, m.role);
    matrix.set(m.user_id, row);
  }
  return matrix;
}

const ORG_RANK: Record<OrgRole, number> = { member: 0, admin: 1, owner: 2 };
const PROJECT_RANK: Record<ProjectRole | 'none', number> = { none: 0, viewer: 1, analyst: 2, project_admin: 3 };

/** True when the change gives more power than before (the confirmation dialog warns about it). */
export function isElevation(from: OrgRole | ProjectRole | 'none', to: OrgRole | ProjectRole | 'none'): boolean {
  if (from in ORG_RANK && to in ORG_RANK) return ORG_RANK[to as OrgRole] > ORG_RANK[from as OrgRole];
  return PROJECT_RANK[to as ProjectRole | 'none'] > PROJECT_RANK[from as ProjectRole | 'none'];
}

/** The admin function call for a matrix cell change. */
export function projectRoleRequest(userId: string, projectId: string, to: ProjectRole | 'none') {
  return to === 'none'
    ? { action: 'revoke_project_role' as const, userId, projectId }
    : { action: 'grant_project_role' as const, userId, projectId, role: to };
}

export const displayName = (m: Pick<Member, 'fullName' | 'email'>) => m.fullName?.trim() || m.email;

/** Active members first, then by name (Turkish collation). */
export function sortMembers(members: Member[]): Member[] {
  const collator = new Intl.Collator('tr');
  return [...members].sort((a, b) => Number(b.isActive) - Number(a.isActive) || collator.compare(displayName(a), displayName(b)));
}
