/**
 * Library, rerun, export and schedule checks against the running stack: the demo viewer sees saved
 * reports and may rerun and export them but gets no ask/refine/schedule controls; the analyst can
 * schedule. Usage: DEMO_PASSWORD=… node --env-file=.env.local scripts/smoke-viewer.mts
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
  const cookie = () => [...jar].map(([n, v]) => `${n}=${v}`).join('; ');
  const call = (fn: string, body: unknown) =>
    fetch(`${url}/functions/v1/${fn}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${data.session!.access_token}`, apikey: key, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  return { client, userId: data.user.id, cookie, call };
}

const failures: string[] = [];
const check = (ok: boolean, message: string) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${message}`);
  if (!ok) failures.push(message);
};

const viewer = await signIn('viewer@demo.local');
const analyst = await signIn('analyst@demo.local');

const { data: saved } = await viewer.client.from('reports').select('id, title').eq('is_saved', true).order('updated_at', { ascending: false }).limit(1);
const report = saved?.[0];
if (!report) throw new Error('no saved report visible to the viewer (run smoke:refine first)');

const library = await (await fetch(`${base}/reports`, { headers: { cookie: viewer.cookie() } })).text();
check(library.includes(report.title.replace(/&/g, '&amp;').replace(/'/g, '&#x27;')), 'viewer library lists the saved report');
check(!library.includes('href="/ask"'), 'viewer has no Ask entry');
// Messages are also serialized for the client, so look for rendered markup, not just the text.
check(!library.includes('>Benimkiler<'), 'viewer library has no "mine" filter');

const page = await (await fetch(`${base}/reports/${report.id}`, { headers: { cookie: viewer.cookie() } })).text();
check(page.includes('Yeniden çalıştır'), 'viewer sees the rerun button');
check(page.includes('Yazdır / PDF'), 'viewer sees print');
for (const [text, what] of [['placeholder="Raporu değiştirin', 'refine bar'], ['>Zamanla<', 'schedule button'], ['>Kaydet<', 'save button'], ['için seçenekler"', 'block refine menu']]) {
  check(!page.includes(text), `viewer has no ${what}`);
}

const rerun = await viewer.call('run-report', { reportId: report.id });
const rerunBody = await rerun.json() as { runId: string; status: string; blocks: Array<{ id: string; type: string; sql?: string }> };
check(rerun.status === 200 && rerunBody.status === 'succeeded', `viewer rerun → ${rerun.status} ${rerunBody.status}`);
check(rerunBody.blocks.every((b) => b.sql === undefined), 'rerun response contains no SQL');

const exportable = rerunBody.blocks.find((b) => b.type !== 'kpi') ?? rerunBody.blocks[0]!;
const csv = await viewer.call('export-report', { runId: rerunBody.runId, blockId: exportable.id });
const bytes = new Uint8Array(await csv.arrayBuffer());
check(csv.status === 200 && (csv.headers.get('content-type') ?? '').startsWith('text/csv') && bytes[0] === 0xef,
  `viewer CSV export of ${exportable.id} → ${csv.status}, ${bytes.length} bytes, ${csv.headers.get('content-disposition')}`);

const refine = await viewer.call('report-agent', { action: 'refine', reportId: report.id, instruction: 'Sadece Ege' });
check(refine.status === 403, `viewer refine is refused (${refine.status})`);
const { error: viewerSchedule } = await viewer.client.from('report_schedules')
  .insert({ report_id: report.id, owner_id: viewer.userId, frequency: 'daily', run_at_local: '08:00:00' });
check(viewerSchedule !== null, 'viewer cannot create a schedule');

const { data: schedule, error: analystSchedule } = await analyst.client.from('report_schedules')
  .insert({ report_id: report.id, owner_id: analyst.userId, frequency: 'weekly', weekday: 1, run_at_local: '08:00:00', timezone: 'Europe/Istanbul' })
  .select('id, next_run_at').single();
check(!analystSchedule && schedule?.next_run_at !== null, `analyst scheduled it (next run ${schedule?.next_run_at})`);
const { data: audit } = await viewer.client.from('audit_log').select('action').in('action', ['report.run', 'report.export'])
  .eq('actor_id', viewer.userId).limit(50);
const actions = new Set((audit ?? []).map((a) => a.action as string));
check(actions.has('report.run') && actions.has('report.export'), 'viewer rerun and export are audited');
if (schedule) await analyst.client.from('report_schedules').delete().eq('id', schedule.id);

console.log(failures.length === 0 ? '\nviewer checks passed' : `\n${failures.length} check(s) failed`);
process.exit(failures.length === 0 ? 0 : 1);
