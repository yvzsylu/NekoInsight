/**
 * Data onboarding end to end, as the console does it: the project admin uploads a small CSV to
 * Storage, ingests and profiles it, approves the table, asks a question about it and checks the
 * numbers. The table is disabled afterwards so it does not join the demo's AI context.
 * Usage: DEMO_PASSWORD=… node --env-file=.env.local scripts/smoke-data.mts
 */
import { createServerClient } from '@supabase/ssr';

const base = process.env.CONSOLE_URL ?? 'http://localhost:3000';
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const password = process.env.DEMO_PASSWORD!;
if (!url || !key || !password) throw new Error('Supabase URL, publishable key and DEMO_PASSWORD are required');

const CSV = `kampanya,kanal,ay,butce_tl,potansiyel_musteri
Kış Fırsatları,Sosyal Medya,2026-01,45000,320
Kış Fırsatları,E-posta,2026-01,12000,140
Bahar Lastik,Sosyal Medya,2026-03,52000,410
Bahar Lastik,Arama Motoru,2026-03,61000,380
Bahar Lastik,E-posta,2026-03,9000,95
Yaz Bakımı,Arama Motoru,2026-06,70500,505
Yaz Bakımı,Sosyal Medya,2026-06,38000,290
Bayi Günleri,Etkinlik,2026-09,88000,210
Sonbahar Aküler,Arama Motoru,2026-10,43500,300
Sonbahar Aküler,E-posta,2026-10,7500,88
`;
const expected = new Map<string, number>();
for (const line of CSV.trim().split('\n').slice(1)) {
  const [, channel, , budget] = line.split(',');
  expected.set(channel!, (expected.get(channel!) ?? 0) + Number(budget));
}

const jar = new Map<string, string>();
const admin = createServerClient(url, key, {
  cookies: {
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
  },
});
const { data: auth, error } = await admin.auth.signInWithPassword({ email: 'admin@demo.local', password });
if (error || !auth.session) throw new Error('admin sign-in failed');
const token = auth.session.access_token;
const headers = { authorization: `Bearer ${token}`, apikey: key };
const call = async <T,>(fn: string, body: unknown): Promise<T> => {
  const res = await fetch(`${url}/functions/v1/${fn}`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`${fn}: HTTP ${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
};
const failures: string[] = [];
const check = (ok: boolean, message: string) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${message}`);
  if (!ok) failures.push(message);
};

const { data: project } = await admin.from('projects').select('id').eq('name', 'Neko Parts').single();
const projectId = project!.id as string;
const tableName = 'kampanya_butceleri';
const path = `${projectId}/${Date.now()}-${tableName}.csv`;

let started = Date.now();
const upload = await fetch(`${url}/storage/v1/object/uploads/${path}`, {
  method: 'POST', headers: { ...headers, 'content-type': 'text/csv', 'x-upsert': 'false' }, body: CSV,
});
check(upload.ok, `upload to Storage → ${upload.status}`);
const ingested = await call<{ dataSourceId: string; tableId: string; rowCount: number; columns: Array<{ name: string; type: string }> }>(
  'ingest-file', { projectId, path, dataSourceName: 'Kampanya Bütçeleri', tableName, replace: true },
);
check(ingested.rowCount === 10, `ingested ${ingested.rowCount} rows: ${ingested.columns.map((c) => `${c.name}:${c.type}`).join(', ')}`);
const profiled = await call<{ tables?: number; metrics?: number; model?: string }>('profile-source', { dataSourceId: ingested.dataSourceId });
console.log(`     profiled in ${((Date.now() - started) / 1000).toFixed(1)} s with ${profiled.model}`);

const { data: table } = await admin.from('dataset_tables').select('id, approved, ai_description, dataset_columns(column_name, semantic_type, ai_description)')
  .eq('id', ingested.tableId).single();
check(table?.approved === false && Boolean(table?.ai_description), `draft dictionary: "${table?.ai_description}"`);
const { error: approveError } = await admin.from('dataset_tables').update({ approved: true, enabled: true }).eq('id', ingested.tableId);
check(!approveError, 'table approved');

// The project switcher cookie selects Neko Parts (the admin's default is the first project by name).
const cookie = [...[...jar].map(([n, v]) => `${n}=${v}`), `ni-project=${projectId}`].join('; ');
const dataPage = await (await fetch(`${base}/data`, { headers: { cookie } })).text();
check(dataPage.includes('>kampanya_butceleri<') && dataPage.includes('Kampanya Bütçeleri'), 'Data page lists the new source and table');

started = Date.now();
const created = await call<{ reportId: string; runId: string }>('report-agent', {
  action: 'create', projectId, question: 'Kampanya bütçelerinde kanallara göre toplam bütçe ne kadar?',
});
let run: { status: string; result: { blocks: Array<{ rows: Array<Record<string, unknown>>; error?: string; columns: Array<{ name: string }> }> } | null } | null = null;
for (let i = 0; i < 120; i++) {
  const { data } = await admin.from('report_runs').select('status, result').eq('id', created.runId).single();
  run = data;
  if (run && !['queued', 'running'].includes(run.status)) break;
  await new Promise((r) => setTimeout(r, 1000));
}
check(run?.status === 'succeeded', `question answered → ${run?.status} in ${((Date.now() - started) / 1000).toFixed(1)} s`);
// Find a block whose rows map each channel to its total budget.
const matching = (run?.result?.blocks ?? []).find((b) => {
  if (b.error || b.rows.length !== expected.size) return false;
  return b.rows.every((row) => {
    const values = Object.values(row);
    const channel = values.find((v) => typeof v === 'string' && expected.has(v)) as string | undefined;
    return channel !== undefined && values.some((v) => Number(v) === expected.get(channel));
  });
});
check(matching !== undefined, `answer matches the CSV: ${[...expected].map(([k, v]) => `${k}=${v}`).join(', ')}`);

const { error: disableError } = await admin.from('dataset_tables').update({ enabled: false }).eq('id', ingested.tableId);
check(!disableError, 'table disabled again (kept out of the demo context)');
console.log(failures.length === 0 ? `\ndata onboarding passed (report ${created.reportId})` : `\n${failures.length} check(s) failed`);
process.exit(failures.length === 0 ? 0 : 1);
