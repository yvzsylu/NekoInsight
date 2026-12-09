import { createClient } from '@supabase/supabase-js';
import { DEMO_USERS, passwordFor } from './demo.ts';
import { demoPasswords, requireEnv } from './env.ts';

const passwords = demoPasswords();

let failures = 0;
for (const user of DEMO_USERS) {
  const client = createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_PUBLISHABLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInWithPassword({ email: user.email, password: passwordFor(user, passwords) });
  const projects = data.session ? (await client.from('projects').select('name').order('name')).data ?? [] : [];
  const ok = !error && data.session !== null;
  if (!ok) failures += 1;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${user.email}${ok ? `  projects: ${projects.map((p) => p.name).join(', ') || '-'}` : `  ${error?.message ?? ''}`}`);
}
process.exitCode = failures === 0 ? 0 : 1;
