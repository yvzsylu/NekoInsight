/** Fixed demo tenancy; ids match supabase/seed.sql. */
export const DEMO_ORG_ID = '0de10000-0000-4000-8000-000000000001';

export const DEMO_PROJECTS = {
  nekoParts: { id: 'a1b2c3d4-0001-4000-8000-000000000001', name: 'Neko Parts', dataset: 'neko_parts' },
  freshFoods: { id: 'a1b2c3d4-0002-4000-8000-000000000002', name: 'Fresh Foods', dataset: 'fresh_foods' },
} as const;

export type OrgRole = 'owner' | 'admin' | 'member';
export type ProjectRole = 'viewer' | 'analyst' | 'project_admin';

export interface DemoUser {
  email: string;
  fullName: string;
  orgRole: OrgRole;
  memberships: { projectId: string; role: ProjectRole }[];
}

export const DEMO_USERS: readonly DemoUser[] = [
  { email: 'admin@demo.local', fullName: 'Ayşe Demir', orgRole: 'owner', memberships: [] },
  {
    email: 'analyst@demo.local', fullName: 'Mert Kaya', orgRole: 'member',
    memberships: [{ projectId: DEMO_PROJECTS.nekoParts.id, role: 'analyst' }],
  },
  {
    email: 'viewer@demo.local', fullName: 'Selin Aydın', orgRole: 'member',
    memberships: [{ projectId: DEMO_PROJECTS.nekoParts.id, role: 'viewer' }],
  },
  {
    email: 'foods@demo.local', fullName: 'Can Yıldız', orgRole: 'member',
    memberships: [{ projectId: DEMO_PROJECTS.freshFoods.id, role: 'analyst' }],
  },
];

export interface ProfileRow {
  id: string;
  org_id: string;
  email: string;
  full_name: string;
  org_role: OrgRole;
  is_active: boolean;
}

export interface MembershipRow {
  project_id: string;
  user_id: string;
  role: ProjectRole;
}

export function profileRows(ids: ReadonlyMap<string, string>): ProfileRow[] {
  return DEMO_USERS.map((user) => ({
    id: idFor(ids, user.email),
    org_id: DEMO_ORG_ID,
    email: user.email,
    full_name: user.fullName,
    org_role: user.orgRole,
    is_active: true,
  }));
}

export function membershipRows(ids: ReadonlyMap<string, string>): MembershipRow[] {
  return DEMO_USERS.flatMap((user) =>
    user.memberships.map((m) => ({ project_id: m.projectId, user_id: idFor(ids, user.email), role: m.role })));
}

function idFor(ids: ReadonlyMap<string, string>, email: string): string {
  const id = ids.get(email);
  if (!id) throw new Error(`no auth user id for ${email}`);
  return id;
}

export interface DemoPasswords {
  demo: string;
  /** Optional separate password for the org owner, so a shared demo can publish `demo` without handing out admin. */
  owner?: string;
}

/** The password a demo user signs in with. */
export function passwordFor(user: DemoUser, passwords: DemoPasswords): string {
  return user.orgRole === 'owner' && passwords.owner ? passwords.owner : passwords.demo;
}
