/**
 * Creates a few saved demo reports through report-agent, so a fresh demo has something in
 * "Kayıtlı raporlar". Skips a project that already has saved reports.
 * Usage: scripts/with-cloud-env.sh npm run seed:reports (or with-local-env.sh); uses the real LLM.
 */
import { createClient } from '@supabase/supabase-js';
import { DEMO_PROJECTS, DEMO_USERS, passwordFor } from './demo.ts';
import { demoPasswords, requireEnv } from './env.ts';

const QUESTIONS: Record<string, { email: string; questions: string[] }> = {
  [DEMO_PROJECTS.nekoParts.id]: {
    email: 'analyst@demo.local',
    questions: [
      'Son 12 ayda aylık ciro ve sipariş sayısı nasıl değişti?',
      'Son üç ayda satışı en çok düşen 10 bayiyi şehirleriyle göster.',
      'Bölgelere göre bu yılın iade oranı nedir?',
    ],
  },
  [DEMO_PROJECTS.freshFoods.id]: {
    email: 'foods@demo.local',
    questions: ['Son 6 ayda mağaza bazında fire oranı en yüksek 10 mağaza hangileri?'],
  },
};

const url = requireEnv('SUPABASE_URL');
const key = requireEnv('SUPABASE_PUBLISHABLE_KEY');
const passwords = demoPasswords();
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let failures = 0;
for (const [projectId, { email, questions }] of Object.entries(QUESTIONS)) {
  const user = DEMO_USERS.find((u) => u.email === email);
  if (!user) throw new Error(`${email} is not a demo user`);
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: auth, error } = await client.auth.signInWithPassword({ email, password: passwordFor(user, passwords) });
  if (error || !auth.session) throw new Error(`${email}: sign-in failed`);

  const existing = await client.from('reports').select('id', { count: 'exact', head: true }).eq('project_id', projectId).eq('is_saved', true);
  if ((existing.count ?? 0) > 0) {
    console.log(`  ${email}: ${existing.count} saved reports already, skipped`);
    continue;
  }

  for (const question of questions) {
    const res = await fetch(`${url}/functions/v1/report-agent`, {
      method: 'POST',
      headers: { authorization: `Bearer ${auth.session.access_token}`, apikey: key, 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'create', projectId, question }),
    });
    if (res.status !== 202) {
      failures += 1;
      console.log(`FAIL ${question}: HTTP ${res.status} ${await res.text()}`);
      continue;
    }
    const { reportId, runId } = (await res.json()) as { reportId: string; runId: string };
    let status = 'queued';
    for (let i = 0; i < 120 && ['queued', 'running'].includes(status); i++) {
      await sleep(1000);
      const run = await client.from('report_runs').select('status').eq('id', runId).single();
      status = (run.data?.status as string | undefined) ?? status;
    }
    if (status !== 'succeeded') {
      failures += 1;
      console.log(`FAIL ${question}: run ${status}`);
      continue;
    }
    const saved = await client.from('reports').update({ is_saved: true }).eq('id', reportId).select('title').single();
    if (saved.error) {
      failures += 1;
      console.log(`FAIL ${question}: save failed (${saved.error.message})`);
      continue;
    }
    console.log(`OK   ${email}: "${saved.data.title as string}"`);
  }
}
process.exitCode = failures === 0 ? 0 : 1;
