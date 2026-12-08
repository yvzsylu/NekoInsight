import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { demoDatasetFiles, ingestDemoDatasets } from './datasets.ts';
import { DEMO_USERS } from './demo.ts';
import { requireEnv } from './env.ts';
import { ensureAuthUsers, upsertTenancy } from './users.ts';

const admin = createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SECRET_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});

const ids = await ensureAuthUsers(admin, requireEnv('DEMO_PASSWORD'));
await upsertTenancy(admin, ids);

const { error } = await admin.rpc('log_event', {
  p_action: 'seed.demo_users',
  p_entity: 'organization',
  p_details: { users: DEMO_USERS.map((u) => u.email) },
});
if (error) throw new Error(`audit failed: ${error.message}`);

console.log(`demo users ready: ${DEMO_USERS.map((u) => u.email).join(', ')}`);

const owner = DEMO_USERS.find((u) => u.orgRole === 'owner');
if (!owner) throw new Error('demo owner missing');
console.log('loading demo datasets:');
await ingestDemoDatasets(
  {
    url: requireEnv('SUPABASE_URL'),
    secretKey: requireEnv('SUPABASE_SECRET_KEY'),
    publishableKey: requireEnv('SUPABASE_PUBLISHABLE_KEY'),
    adminEmail: owner.email,
    password: requireEnv('DEMO_PASSWORD'),
  },
  await demoDatasetFiles(join(import.meta.dirname, '..', '..', '..', 'datasets')),
);
