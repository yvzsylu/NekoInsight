import type { SupabaseClient } from '@supabase/supabase-js';
import type { OrgRole, ProjectRole } from '@/lib/roles';
import { buildMatrix, type Member, type ProjectRef, type RoleMatrix, sortMembers } from './model';

export interface MembersData {
  members: Member[];
  projects: ProjectRef[];
  matrix: RoleMatrix;
}

/** Org members, projects and memberships, as an org admin reads them under RLS. */
export async function loadMembers(supabase: SupabaseClient): Promise<MembersData> {
  const [profiles, projects, memberships] = await Promise.all([
    supabase.from('profiles').select('id, email, full_name, org_role, is_active'),
    supabase.from('projects').select('id, name').order('name'),
    supabase.from('project_members').select('user_id, project_id, role'),
  ]);
  return {
    members: sortMembers((profiles.data ?? []).map((p) => ({
      id: p.id as string,
      email: p.email as string,
      fullName: (p.full_name as string | null) ?? null,
      orgRole: p.org_role as OrgRole,
      isActive: p.is_active as boolean,
    }))),
    projects: (projects.data ?? []).map((p) => ({ id: p.id as string, name: p.name as string })),
    matrix: buildMatrix((memberships.data ?? []) as Array<{ user_id: string; project_id: string; role: ProjectRole }>),
  };
}
