import { isOrgAdmin, type OrgRole, type ProjectRole, roleAtLeast } from './roles';

export type NavKey = 'ask' | 'reports' | 'data' | 'members' | 'audit';

export interface NavAccess {
  orgRole: OrgRole;
  /** Role on the current project (null without a project). */
  projectRole: ProjectRole | null;
}

/** Who may open each area; the same rules guard the pages (RLS and functions enforce them again). */
export function canOpen(key: NavKey, access: NavAccess): boolean {
  switch (key) {
    case 'ask':
      return roleAtLeast(access.projectRole, 'analyst');
    case 'reports':
      return roleAtLeast(access.projectRole, 'viewer');
    case 'data':
      return roleAtLeast(access.projectRole, 'project_admin');
    case 'members':
      return isOrgAdmin(access.orgRole);
    case 'audit':
      return isOrgAdmin(access.orgRole) || roleAtLeast(access.projectRole, 'project_admin');
  }
}

export const NAV_ORDER: NavKey[] = ['ask', 'reports', 'data', 'members', 'audit'];

export function visibleNav(access: NavAccess): NavKey[] {
  return NAV_ORDER.filter((key) => canOpen(key, access));
}

/** Where "/" leads: asking for analysts and up, the report library for viewers. */
export function homePath(access: NavAccess): string {
  const first = visibleNav(access)[0];
  return first ? `/${first}` : '/no-project';
}
