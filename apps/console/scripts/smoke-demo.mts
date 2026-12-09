/**
 * The 5-minute demo (docs/DEMO.md, PROJECT.md §11) against the running local stack, checked step by step:
 * ask → refine → suggestion → revert → save + weekly schedule → WF-01 email → viewer and tenancy
 * limits → large export → WF-03 alert → admin audit trail.
 * Uses Gemini (or the mock LLM) through report-agent, n8n through `docker exec`, Mailpit's API.
 * Usage: make smoke-demo (needs make up, make seed, make n8n-import and a running console).
 */
import { execFileSync } from 'node:child_process';
import { createServerClient } from '@supabase/ssr';

const base = process.env.CONSOLE_URL ?? 'http://localhost:3000';
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const password = process.env.DEMO_PASSWORD!;
const mailpit = process.env.MAILPIT_URL ?? 'http://localhost:8025';
const dbContainer = process.env.DB_CONTAINER ?? 'supabase_db_nekoinsight';
const n8nContainer = process.env.N8N_CONTAINER ?? 'nekoinsight-automation-n8n-1';
if (!url || !key || !password) throw new Error('Supabase URL, publishable key and DEMO_PASSWORD are required');

const failures: string[] = [];
const check = (ok: boolean, message: string) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${message}`);
  if (!ok) failures.push(message);
};
const step = (title: string) => console.log(`\n== ${title}`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const psql = (sql: string) =>
  execFileSync('docker', ['exec', dbContainer, 'psql', '-U', 'postgres', '-tAc', sql], { encoding: 'utf8' }).trim();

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
  return {
    client,
    token: data.session.access_token,
    userId: data.user.id,
    cookie: () => [...jar].map(([n, v]) => `${n}=${v}`).join('; '),
  };
}
type Session = Awaited<ReturnType<typeof signIn>>;

async function call(who: Session, fn: string, body: unknown) {
  const res = await fetch(`${url}/functions/v1/${fn}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${who.token}`, apikey: key, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, text: await res.text() };
}

/** Starts a report-agent action and waits for its run to finish. */
async function agent(who: Session, body: Record<string, unknown>) {
  const started = Date.now();
  const res = await call(who, 'report-agent', body);
  if (res.status !== 202) throw new Error(`${body.action}: HTTP ${res.status} ${res.text}`);
  const ids = JSON.parse(res.text) as { reportId: string; version: number; runId: string };
  for (let i = 0; i < 150; i++) {
    const { data } = await who.client.from('report_runs').select('status, result, error').eq('id', ids.runId).single();
    if (data && !['queued', 'running'].includes(data.status as string)) {
      return { ...ids, status: data.status as string, result: data.result as RunResult | null, seconds: (Date.now() - started) / 1000 };
    }
    await sleep(1000);
  }
  throw new Error(`${body.action}: run did not finish`);
}
type RunResult = {
  blocks: Array<{ blockId: string; columns: Array<{ name: string }>; rows: Array<Record<string, unknown>>; rowCount: number }>;
  narrative?: string;
  suggestions?: string[];
};
const allValues = (r: RunResult | null) => (r?.blocks ?? []).flatMap((b) => b.rows.flatMap((row) => Object.values(row)));

async function spec(who: Session, reportId: string, version: number) {
  const { data } = await who.client.from('report_versions').select('spec, change_summary')
    .eq('report_id', reportId).eq('version', version).single();
  return data as {
    spec: { title: string; narrative?: string; suggestions?: string[]; blocks: Array<{ id: string; type: string; chart?: string }> };
    change_summary: string | null;
  };
}

async function mail(predicate: (m: MailSummary) => boolean, seconds = 30) {
  for (let i = 0; i < seconds; i++) {
    const list = await (await fetch(`${mailpit}/api/v1/messages`)).json() as { messages: MailSummary[] };
    const found = list.messages.find(predicate);
    if (found) return found;
    await sleep(1000);
  }
  return undefined;
}
type MailSummary = { ID: string; Subject: string; To: Array<{ Address: string }>; Attachments: number };
const to = (m: MailSummary, address: string) => m.To.some((t) => t.Address === address);

const startedAt = new Date().toISOString();
await fetch(`${mailpit}/api/v1/messages`, { method: 'DELETE' });
const analyst = await signIn('analyst@demo.local');
const viewer = await signIn('viewer@demo.local');
const foods = await signIn('foods@demo.local');
const admin = await signIn('admin@demo.local');
const { data: project } = await analyst.client.from('projects').select('id, name').eq('name', 'Neko Parts').single();
const projectId = project!.id as string;
const dsSchema = `ds_${projectId.replaceAll('-', '').slice(0, 12)}`;
// Dealer name → city, to check which cities a report shows even when it lists dealers only.
const dealerCity = new Map(
  psql(`select string_agg(dealer_name || '=' || city, '|') from ${dsSchema}.dealers`).split('|').map((p) => p.split('=') as [string, string]),
);
const cities = new Set(dealerCity.values());
// A value may be a city, a dealer name, or a label combining them ("Sarı Otomotiv (Ankara - Akü)").
const citiesIn = (value: string): string[] => {
  if (cities.has(value)) return [value];
  const dealer = [...dealerCity.keys()].find((name) => value === name || value.startsWith(`${name} `));
  if (dealer) return [dealerCity.get(dealer)!];
  return [...cities].filter((city) => new RegExp(`(^|[\\s(,-])${city}([\\s),-]|$)`, 'u').test(value));
};
const citiesShown = (r: RunResult | null) =>
  new Set(allValues(r).flatMap((v) => (typeof v === 'string' ? citiesIn(v) : [])));

step('1. Ask (analyst)');
const question = 'Son üç ayda satışı en çok düşen 10 bayiyi şehirleriyle göster, düşüşün hangi ürün gruplarından geldiğini de ekle.';
const v1 = await agent(analyst, { action: 'create', projectId, question });
check(v1.status === 'succeeded', `v1 ${v1.status} in ${v1.seconds.toFixed(1)} s`);
const reportId = v1.reportId;
const s1 = await spec(analyst, reportId, 1);
console.log(`     "${s1.spec.title}" · blocks: ${s1.spec.blocks.map((b) => b.type + (b.chart ? `:${b.chart}` : '')).join(', ')}`);
check(citiesShown(v1.result).has('İzmir'), 'the planted insight shows: İzmir dealers are among the biggest drops');
check((s1.spec.narrative ?? '').length > 50, `written analysis present (${s1.spec.narrative?.length ?? 0} chars)`);
const page = await fetch(`${base}/reports/${reportId}`, { headers: { cookie: `${analyst.cookie()}; ni-project=${projectId}` } });
const html = await page.text();
check(page.status === 200 && html.includes('Yapay zekâ ne yaptı?'), `console report page renders with "Yapay zekâ ne yaptı?" (HTTP ${page.status})`);

step('2. Refine, suggestion, revert');
const v2 = await agent(analyst, { action: 'refine', reportId, instruction: 'Sadece İzmir ve Ankara olsun, grafik bar olsun.' });
const s2 = await spec(analyst, reportId, 2);
check(v2.status === 'succeeded' && v2.version === 2, `v2 ${v2.status}: "${s2.change_summary}"`);
const shown = [...citiesShown(v2.result)];
check(shown.length > 0 && shown.every((c) => c === 'İzmir' || c === 'Ankara'), `v2 shows only İzmir and Ankara dealers (${shown.join(', ')})`);
const charts = s2.spec.blocks.filter((b) => b.type === 'chart');
check(charts.length === 0 || charts.every((b) => b.chart === 'bar' || b.chart === 'stacked_bar'), 'v2 charts are bar charts');
const suggestion = s2.spec.suggestions?.[0];
check(Boolean(suggestion), `a suggestion chip is offered: "${suggestion}"`);
const v3 = await agent(analyst, { action: 'refine', reportId, instruction: suggestion ?? 'Önceki dönemle karşılaştır' });
check(v3.status === 'succeeded' && v3.version === 3, `v3 from the suggestion ${v3.status}: "${(await spec(analyst, reportId, 3)).change_summary}"`);
const v4 = await agent(analyst, { action: 'revert', reportId, version: 2 });
const s4 = await spec(analyst, reportId, 4);
check(v4.status === 'succeeded' && JSON.stringify(s4.spec) === JSON.stringify(s2.spec), 'revert to v2 creates v4 with the v2 spec');

step('3. Save, schedule weekly, WF-01 email');
const saved = await analyst.client.from('reports').update({ is_saved: true }).eq('id', reportId);
check(!saved.error, 'saved');
const { data: schedule, error: scheduleError } = await analyst.client.from('report_schedules').insert({
  report_id: reportId, owner_id: analyst.userId, frequency: 'weekly', weekday: 1, run_at_local: '09:00:00', timezone: 'Europe/Istanbul',
}).select('id, next_run_at').single();
check(!scheduleError && Boolean(schedule?.next_run_at), `weekly schedule created, next run ${schedule?.next_run_at}`);
psql(`update public.report_schedules set next_run_at = now() - interval '1 minute' where id = '${schedule!.id}'`);
execFileSync('docker', ['exec', '-u', 'node', '-e', 'N8N_RUNNERS_BROKER_PORT=5690', n8nContainer, 'n8n', 'execute', '--id=nekoWf01Schedule'],
  { stdio: 'ignore', timeout: 300_000 });
const wf01 = await mail((m) => to(m, 'analyst@demo.local') && m.Subject.startsWith('Zamanlanmış rapor'));
check(Boolean(wf01) && wf01!.Attachments === 1, `Mailpit: "${wf01?.Subject}" with ${wf01?.Attachments ?? 0} attachment`);
check(psql(`select last_sent_at is not null and next_run_at > now() from public.report_schedules where id = '${schedule!.id}'`) === 't',
  'schedule marked sent and moved to next week');

step('4. Viewer and tenancy');
const viewerAsk = await call(viewer, 'report-agent', { action: 'create', projectId, question: 'Bu ay toplam satış ne kadar?' });
check(viewerAsk.status === 403, `viewer cannot ask (${viewerAsk.status})`);
const viewerRefine = await call(viewer, 'report-agent', { action: 'refine', reportId, instruction: 'Sadece Marmara olsun.' });
check(viewerRefine.status === 403, `viewer cannot refine (${viewerRefine.status})`);
check((await call(viewer, 'run-report', { reportId, narrate: false })).status === 200, 'viewer reruns the saved report (200)');
const foodsRead = await foods.client.from('reports').select('id').eq('id', reportId);
check((foodsRead.data ?? []).length === 0, 'foods cannot read the Neko Parts report');
check((await foods.client.from('projects').select('id').eq('id', projectId)).data?.length === 0, 'foods cannot see the Neko Parts project');
check([403, 404].includes((await call(foods, 'run-report', { reportId, narrate: false })).status), 'foods cannot run it');

step('5. Large export → WF-03 alert');
const big = await agent(analyst, {
  action: 'create', projectId,
  question: '2026 yılında her bayinin her ürün grubundaki net satışını, satır sınırı koymadan tüm satırlarıyla tablo olarak listele (bayi, ürün grubu, net satış).',
});
const bigBlock = [...(big.result?.blocks ?? [])].sort((a, b) => b.rowCount - a.rowCount)[0];
check(big.status === 'succeeded' && (bigBlock?.rowCount ?? 0) >= 500, `detail report ${big.status} with ${bigBlock?.rowCount ?? 0} rows`);
const exported = await call(analyst, 'export-report', { runId: big.runId, blockId: bigBlock!.blockId });
check(exported.status === 200, `CSV export (${exported.text.split('\n').length - 2} rows)`);
const alert = await mail((m) => to(m, 'admin@demo.local') && m.Subject === 'Güvenlik uyarısı: Büyük veri dışa aktarımı');
check(Boolean(alert), `Mailpit: "${alert?.Subject}" to admin@demo.local`);

step('6. Admin audit trail');
const { data: trail } = await admin.client.from('audit_log').select('action')
  .eq('actor_id', analyst.userId).gte('at', startedAt);
const actions = new Set((trail ?? []).map((r) => r.action as string));
for (const action of ['report.create', 'report.refine', 'report.revert', 'query.execute', 'report.export', 'export.large']) {
  check(actions.has(action), `admin sees the analyst's ${action}`);
}
const { data: delivered } = await admin.client.from('audit_log').select('id').eq('action', 'schedule.delivered').gte('at', startedAt);
check((delivered ?? []).length >= 1, 'admin sees the scheduled delivery');
const { data: viewerTrail } = await viewer.client.from('audit_log').select('actor_id').gte('at', startedAt);
check((viewerTrail ?? []).every((r) => r.actor_id === viewer.userId), 'the viewer sees only their own audit rows');

// Leave the demo report saved, but don't keep sending weekly emails.
await analyst.client.from('report_schedules').update({ active: false }).eq('id', schedule!.id);

console.log(failures.length === 0 ? '\ndemo walkthrough passed' : `\n${failures.length} check(s) failed`);
process.exit(failures.length === 0 ? 0 : 1);
