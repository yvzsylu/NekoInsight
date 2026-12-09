'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getSession, PROJECT_COOKIE } from '@/lib/session';
import { createClient } from '@/lib/supabase/server';

/** Switches the current project (only to a project the user belongs to). */
export async function selectProject(projectId: string): Promise<void> {
  const id = z.uuid().parse(projectId);
  const session = await getSession();
  if (!session.projects.some((p) => p.id === id)) throw new Error('Unknown project');
  (await cookies()).set(PROJECT_COOKIE, id, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 365 });
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/login');
}
