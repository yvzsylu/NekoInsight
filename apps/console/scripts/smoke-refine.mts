/**
 * Refinement walk-through against the running stack: the analyst creates a report (v1), refines it
 * (v2), refines one block (v3) and reverts to v1 (v4); then saves and rates it, the project admin
 * promotes its queries, and the compare page is loaded. Prints each version's change summary.
 * Usage: DEMO_PASSWORD=… node --env-file=.env.local scripts/smoke-refine.mts
 */
import { createServerClient } from '@supabase/ssr';

const base = process.env.CONSOLE_URL ?? 'http://localhost:3000';
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const password = process.env.DEMO_PASSWORD!;
if (!url || !key || !password) throw new Error('Supabase URL, publishable key and DEMO_PASSWORD are required');

async function signIn(email: string) {
  const jar = new Map<string, string>();
  const client = createServerClient(url, key, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) throw new Error(`${email}: sign-in failed`);
  return { client, token: data.session.access_token, userId: data.user.id, cookie: () => [...jar].map(([n, v]) => `${n}=${v}`).join('; ') };
}

const analyst = await signIn('analyst@demo.local');
const admin = await signIn('admin@demo.local');
const failures: string[] = [];
const check = (ok: boolean, message: string) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${message}`);
  if (!ok) failures.push(message);
};

async function agent(body: Record<string, unknown>) {
  const res = await fetch(`${url}/functions/v1/report-agent`, {
    method: 'POST',
    headers: { authorization: `Bearer ${analyst.token}`, apikey: key, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.status !== 202) throw new Error(`${body.action}: HTTP ${res.status} ${await res.text()}`);
  const ids = await res.json() as { reportId: string; version: number; runId: string };
  for (let i = 0; i < 120; i++) {
    const { data } = await analyst.client.from('report_runs').select('status').eq('id', ids.runId).single();
    if (data && !['queued', 'running'].includes(data.status as string)) return { ...ids, status: data.status as string };
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`${body.action}: run did not finish`);
}

const { data: membership } = await analyst.client.from('project_members').select('project_id').limit(1).single();
const projectId = membership!.project_id as string;

const v1 = await agent({ action: 'create', projectId, question: 'Bu yıl bölgelere göre ciro ve sipariş sayısı nedir?' });
check(v1.status === 'succeeded' && v1.version === 1, `v1 created (${v1.status})`);
const reportId = v1.reportId;
const { data: spec1 } = await analyst.client.from('report_versions').select('spec').eq('report_id', reportId).eq('version', 1).single();
const blocks1 = (spec1!.spec as { blocks: Array<{ id: string; type: string }> }).blocks;

const v2 = await agent({ action: 'refine', reportId, instruction: 'Sadece Marmara ve Ege bölgelerini göster.' });
check(v2.status === 'succeeded' && v2.version === 2, `v2 refine (${v2.status})`);
const target = blocks1.find((b) => b.type === 'chart') ?? blocks1.find((b) => b.type === 'table') ?? blocks1[0]!;
const v3 = await agent({ action: 'refine_block', reportId, blockId: target.id, instruction: 'Bu bölümü tablo olarak göster.' });
check(v3.status === 'succeeded' && v3.version === 3, `v3 block refine on ${target.id} (${v3.status})`);
const v4 = await agent({ action: 'revert', reportId, version: 1 });
check(v4.status === 'succeeded' && v4.version === 4, `v4 revert to v1 (${v4.status})`);

const { data: versions } = await analyst.client.from('report_versions').select('version, instruction, change_summary')
  .eq('report_id', reportId).order('version');
for (const v of versions ?? []) console.log(`     v${v.version}: ${v.change_summary ?? '–'}  ← "${v.instruction}"`);
const { data: specs } = await analyst.client.from('report_versions').select('version, spec').eq('report_id', reportId);
const sqlOf = (n: number) => JSON.stringify((specs!.find((s) => s.version === n)!.spec as { blocks: unknown[] }).blocks);
check(sqlOf(4) === sqlOf(1), 'v4 has the same blocks as v1');

const { error: saveError } = await analyst.client.from('reports').update({ is_saved: true }).eq('id', reportId);
check(!saveError, 'analyst saved the report');
// Same steps as lib/report/feedback.ts: update, else insert (clients may not upsert key columns).
const rate = async (rating: 1 | -1) => {
  const { data: updated } = await analyst.client.from('report_feedback').update({ rating, comment: 'Faydalı' })
    .eq('run_id', v4.runId).eq('user_id', analyst.userId).select('run_id');
  if (updated && updated.length > 0) return null;
  return (await analyst.client.from('report_feedback').insert({ run_id: v4.runId, user_id: analyst.userId, rating, comment: 'Faydalı' })).error;
};
check((await rate(-1)) === null && (await rate(1)) === null, 'analyst rated the report (down, then changed to up)');
const { data: stored } = await analyst.client.from('report_feedback').select('rating').eq('run_id', v4.runId).single();
check(stored?.rating === 1, 'the rating was updated in place');

// The org owner acts as project admin; promote one block's SQL like the dialog does.
const { data: spec4 } = await admin.client.from('report_versions').select('spec').eq('report_id', reportId).eq('version', 4).single();
const firstBlock = (spec4!.spec as { blocks: Array<{ sql: string }> }).blocks[0]!;
const { data: promoted, error: promoteError } = await admin.client.from('verified_queries')
  .insert({ project_id: projectId, question: 'Bu yıl bölgelere göre ciro', sql: firstBlock.sql, created_by: admin.userId }).select('id').single();
check(!promoteError, `admin promoted a verified query${promoteError ? ` (${promoteError.message})` : ''}`);
const { error: analystPromote } = await analyst.client.from('verified_queries')
  .insert({ project_id: projectId, question: 'x', sql: 'select 1', created_by: analyst.userId });
check(analystPromote !== null, 'analyst cannot promote');

const { data: audit } = await admin.client.from('audit_log').select('action').in('entity_id', [reportId, promoted?.id ?? '']);
const actions = new Set((audit ?? []).map((a) => a.action as string));
for (const action of ['report.create', 'report.refine', 'report.refine_block', 'report.revert', 'report.save', 'verified_query.insert']) {
  check(actions.has(action), `audit has ${action}`);
}

const compare = await fetch(`${base}/reports/${reportId}/compare?a=1&b=3`, { headers: { cookie: analyst.cookie() } });
const html = await compare.text();
check(compare.status === 200 && html.includes('Sürüm 1 ↔ Sürüm 3') && html.includes('Değişti'), 'compare page shows v1 ↔ v3 with changes');
const page = await fetch(`${base}/reports/${reportId}`, { headers: { cookie: analyst.cookie() } });
check(page.status === 200 && (await page.text()).includes('Sürüm 4'), 'report page shows version 4');

if (promoted) await admin.client.from('verified_queries').delete().eq('id', promoted.id);
console.log(failures.length === 0 ? `\nrefinement walk-through passed (report ${reportId})` : `\n${failures.length} check(s) failed`);
process.exit(failures.length === 0 ? 0 : 1);
