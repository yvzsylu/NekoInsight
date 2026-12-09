import type { SupabaseClient } from '@supabase/supabase-js';
import { DEMO_USERS, type DemoPasswords, membershipRows, passwordFor, profileRows } from './demo.ts';

/** Turns the database lock on published demo passwords on or off (migration 20261209160000). */
async function setDemoPasswordLock(admin: SupabaseClient, locked: boolean): Promise<void> {
  const { error } = await admin.from('app_settings')
    .upsert({ key: 'demo_passwords_locked', value: locked, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) throw new Error(`demo password lock failed: ${error.message}`);
}

/**
 * Creates the demo auth users (or resets their password) and returns email → id.
 * The password lock is lifted only while the passwords are set.
 */
export async function ensureAuthUsers(admin: SupabaseClient, passwords: DemoPasswords): Promise<Map<string, string>> {
  await setDemoPasswordLock(admin, false);
  try {
    return await upsertAuthUsers(admin, passwords);
  } finally {
    await setDemoPasswordLock(admin, true);
  }
}

async function upsertAuthUsers(admin: SupabaseClient, passwords: DemoPasswords): Promise<Map<string, string>> {
  const existing = new Map<string, string>();
  for (let page = 1; ; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`listUsers failed: ${error.message}`);
    for (const user of data.users) if (user.email) existing.set(user.email, user.id);
    if (data.users.length < 200) break;
  }

  const ids = new Map<string, string>();
  for (const user of DEMO_USERS) {
    const password = passwordFor(user, passwords);
    const knownId = existing.get(user.email);
    if (knownId) {
      const { error } = await admin.auth.admin.updateUserById(knownId, { password, email_confirm: true });
      if (error) throw new Error(`updating ${user.email} failed: ${error.message}`);
      ids.set(user.email, knownId);
      continue;
    }
    const { data, error } = await admin.auth.admin.createUser({
      email: user.email,
      password,
      email_confirm: true,
      user_metadata: { full_name: user.fullName },
    });
    if (error || !data.user) throw new Error(`creating ${user.email} failed: ${error?.message ?? 'no user'}`);
    ids.set(user.email, data.user.id);
  }
  return ids;
}

/** Upserts profiles and project memberships for the demo users. */
export async function upsertTenancy(admin: SupabaseClient, ids: ReadonlyMap<string, string>): Promise<void> {
  const profiles = await admin.from('profiles').upsert(profileRows(ids), { onConflict: 'id' });
  if (profiles.error) throw new Error(`profiles upsert failed: ${profiles.error.message}`);

  const memberships = await admin.from('project_members').upsert(membershipRows(ids), { onConflict: 'project_id,user_id' });
  if (memberships.error) throw new Error(`project_members upsert failed: ${memberships.error.message}`);
}
