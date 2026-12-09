/**
 * End-to-end check of Ask → report: signs in as the demo analyst, asks questions through
 * report-agent (real LLM provider of the running functions), follows the run over Realtime,
 * then loads each report page from the running console (CONSOLE_URL) and checks what it shows.
 * Usage: DEMO_PASSWORD=… node --env-file=.env.local scripts/smoke-ask.mts ["question" …]
 */
import { createServerClient } from '@supabase/ssr';

const base = process.env.CONSOLE_URL ?? 'http://localhost:3000';
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const password = process.env.DEMO_PASSWORD;
if (!url || !key || !password) throw new Error('Supabase URL, publishable key and DEMO_PASSWORD are required');

const questions = process.argv.slice(2).length > 0 ? process.argv.slice(2) : [
  'Bu yıl bölgelere göre toplam ciro nedir?',
  'Son 6 ayda aylık sipariş sayısı nasıl değişti?',
  'En çok ciro getiren 10 ürün hangileri?',
];

const jar = new Map<string, string>();
const supabase = createServerClient(url, key, {
  cookies: {
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
  },
});
const { data: auth, error } = await supabase.auth.signInWithPassword({ email: 'analyst@demo.local', password });
if (error || !auth.session) throw new Error(`sign-in failed: ${error?.code}`);
const cookie = () => [...jar].map(([n, v]) => `${n}=${v}`).join('; ');

const { data: membership } = await supabase.from('project_members').select('project_id').limit(1).single();
const projectId = membership!.project_id as string;

// Realtime: count report_runs events the analyst may see (RLS applies to postgres_changes).
const events = new Map<string, number>();
await supabase.realtime.setAuth(auth.session.access_token);
await new Promise<void>((resolve, reject) => {
  supabase.channel('smoke-runs')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'report_runs' }, (payload) => {
      const id = (payload.new as { report_id?: string }).report_id ?? '';
      events.set(id, (events.get(id) ?? 0) + 1);
    })
    .subscribe((status) => (status === 'SUBSCRIBED' ? resolve() : status === 'CHANNEL_ERROR' ? reject(new Error(status)) : undefined));
});

let failures = 0;
for (const question of questions) {
  const started = Date.now();
  const res = await fetch(`${url}/functions/v1/report-agent`, {
    method: 'POST',
    headers: { authorization: `Bearer ${auth.session.access_token}`, apikey: key, 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'create', projectId, question }),
  });
  if (res.status !== 202) {
    console.log(`FAIL ${question}: HTTP ${res.status} ${await res.text()}`);
    failures++;
    continue;
  }
  const { reportId } = await res.json() as { reportId: string };
  let run: { status: string; steps: unknown[]; result: { blocks: Array<{ blockId: string; rowCount: number; error?: string }> } | null } | null = null;
  for (let i = 0; i < 120; i++) {
    const { data } = await supabase.from('report_runs').select('status, steps, result').eq('report_id', reportId).single();
    run = data;
    if (run && !['queued', 'running'].includes(run.status)) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  const { data: version } = await supabase.from('report_versions').select('spec').eq('report_id', reportId).single();
  const spec = version!.spec as { title: string; blocks: Array<{ id: string; type: string; label?: string; title?: string }>; narrative?: string };
  const page = await fetch(`${base}/reports/${reportId}`, { headers: { cookie: cookie() } });
  const html = await page.text();
  const titlesShown = spec.blocks.filter((b) => html.includes((b.label ?? b.title ?? '').replace(/&/g, '&amp;').replace(/'/g, '&#x27;')));
  const blocks = run?.result?.blocks ?? [];
  console.log([
    `${run?.status === 'succeeded' ? 'ok  ' : 'FAIL'} "${question}" → ${run?.status} in ${((Date.now() - started) / 1000).toFixed(1)} s`,
    `     title: ${spec.title}`,
    `     blocks: ${spec.blocks.map((b) => `${b.type}:${b.id}`).join(', ')}`,
    `     rows: ${blocks.map((b) => (b.error ? `${b.blockId}=error` : `${b.blockId}=${b.rowCount}`)).join(', ')}`,
    `     narrative: ${spec.narrative ? `${spec.narrative.length} chars` : 'none'}; steps: ${run?.steps.length}; realtime events: ${events.get(reportId) ?? 0}`,
    `     page: HTTP ${page.status}, block titles rendered ${titlesShown.length}/${spec.blocks.length}, analysis ${html.includes('Analiz') ? 'shown' : 'missing'}`,
  ].join('\n'));
  if (run?.status !== 'succeeded' || page.status !== 200 || titlesShown.length !== spec.blocks.length || (events.get(reportId) ?? 0) === 0) failures++;
}

await supabase.removeAllChannels();
console.log(failures === 0 ? '\nall questions answered' : `\n${failures} question(s) failed`);
process.exit(failures === 0 ? 0 : 1);
