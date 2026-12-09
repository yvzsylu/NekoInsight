import 'server-only';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { effectiveRole, isOrgAdmin, type OrgRole, type ProjectRole } from './roles';
import { createClient } from './supabase/server';

export const PROJECT_COOKIE = 'ni-project';

export interface ProjectSummary {
  id: string;
  name: string;
  role: ProjectRole;
}

export interface SessionContext {
  userId: string;
  email: string;
  fullName: string | null;
  orgRole: OrgRole;
  orgName: string;
  aal: 'aal1' | 'aal2';
  /** Org admins must complete MFA before using the console (app_settings.require_admin_mfa). */
  mfaRequired: boolean;
  projects: ProjectSummary[];
  current: ProjectSummary | null;
}

/**
 * Data access layer for the signed-in user (one round of queries per request, RLS-scoped).
 * Redirects to /login without a valid session and signs out deactivated users.
 */
export const getSession = cache(async (): Promise<SessionContext> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const claims = auth?.claims;
  if (!claims?.sub) redirect('/login');

  const [profileRes, projectsRes, membershipsRes, settingRes] = await Promise.all([
    supabase.from('profiles').select('email, full_name, org_role, is_active, organizations(name)').eq('id', claims.sub)
      .maybeSingle(),
    supabase.from('projects').select('id, name').order('name'),
    supabase.from('project_members').select('project_id, role').eq('user_id', claims.sub),
    supabase.from('app_settings').select('value').eq('key', 'require_admin_mfa').maybeSingle(),
  ]);
  const profile = profileRes.data;
  if (!profile) redirect('/auth/signout?reason=noProfile');
  if (!profile.is_active) redirect('/auth/signout?reason=inactive');

  const orgRole = profile.org_role as OrgRole;
  const memberships = new Map((membershipsRes.data ?? []).map((m) => [m.project_id as string, m.role as ProjectRole]));
  const projects: ProjectSummary[] = (projectsRes.data ?? []).flatMap((p) => {
    const role = effectiveRole(orgRole, memberships.get(p.id) ?? null);
    return role ? [{ id: p.id as string, name: p.name as string, role }] : [];
  });
  const chosen = (await cookies()).get(PROJECT_COOKIE)?.value;
  const current = projects.find((p) => p.id === chosen) ?? projects[0] ?? null;
  const org = profile.organizations as { name: string } | { name: string }[] | null;

  return {
    userId: claims.sub,
    email: profile.email as string,
    fullName: (profile.full_name as string | null) ?? null,
    orgRole,
    orgName: (Array.isArray(org) ? org[0]?.name : org?.name) ?? '',
    aal: claims.aal === 'aal2' ? 'aal2' : 'aal1',
    mfaRequired: isOrgAdmin(orgRole) && settingRes.data?.value !== false,
    projects,
    current,
  };
});
