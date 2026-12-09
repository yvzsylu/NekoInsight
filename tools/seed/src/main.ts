import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { adminAccessToken, demoDatasetFiles, ingestDemoDatasets } from './datasets.ts';
import { DEMO_PROJECTS, DEMO_USERS, passwordFor } from './demo.ts';
import { approveDemoDictionary, dataSourceId, profileSource, readDictionary } from './dictionary.ts';
import { demoPasswords, requireEnv } from './env.ts';
import { ensureAuthUsers, upsertTenancy } from './users.ts';

const admin = createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SECRET_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});

const passwords = demoPasswords();
const ids = await ensureAuthUsers(admin, passwords);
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
const datasetsRoot = join(import.meta.dirname, '..', '..', '..', 'datasets');
const deps = {
  url: requireEnv('SUPABASE_URL'),
  secretKey: requireEnv('SUPABASE_SECRET_KEY'),
  publishableKey: requireEnv('SUPABASE_PUBLISHABLE_KEY'),
  adminEmail: owner.email,
  password: passwordFor(owner, passwords),
};
console.log('loading demo datasets:');
await ingestDemoDatasets(deps, await demoDatasetFiles(datasetsRoot));

console.log('profiling and approving demo dictionaries:');
const token = await adminAccessToken(deps);
for (const project of Object.values(DEMO_PROJECTS)) {
  const sourceId = await dataSourceId(admin, project.id, project.name);
  const profile = await profileSource(deps.url, deps.publishableKey, token, sourceId);
  await approveDemoDictionary(admin, project.id, sourceId, await readDictionary(datasetsRoot, project.dataset));
  console.log(`  ${project.name.padEnd(12)} profiled with ${profile.model}; dictionary approved`);
}
const approved = await admin.rpc('log_event', {
  p_action: 'seed.dictionary_approved',
  p_entity: 'organization',
  p_details: { projects: Object.values(DEMO_PROJECTS).map((p) => p.name) },
});
if (approved.error) throw new Error(`audit failed: ${approved.error.message}`);
