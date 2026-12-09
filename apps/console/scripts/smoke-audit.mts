/**
 * Audit page against the running stack. The actions the T26–T30 walk-throughs performed must be in
 * the log with the right actor and project, findable through the page filters. The CSV export
 * must work and be audited. Non-admins get the forbidden state.
 * Run after smoke:ask, smoke:refine, smoke:viewer, smoke:data and smoke:members.
 * Usage: DEMO_PASSWORD=… node --env-file=.env.local scripts/smoke-audit.mts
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
  const get = (path: string) => fetch(`${base}${path}`, { headers: { cookie: [...jar].map(([n, v]) => `${n}=${v}`).join('; ') }, redirect: 'manual' });
  return { client, userId: data.user.id, get };
}

const failures: string[] = [];
const check = (ok: boolean, message: string) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${message}`);
  if (!ok) failures.push(message);
};

const owner = await signIn('admin@demo.local');
const { data: profiles } = await owner.client.from('profiles').select('id, email, full_name');
const idOf = (email: string) => profiles!.find((p) => p.email === email)!.id as string;
const nameOf = (email: string) => { const p = profiles!.find((x) => x.email === email)!; return (p.full_name as string | null) || email; };
const { data: neko } = await owner.client.from('projects').select('id, name').eq('name', 'Neko Parts').single();

for (const email of ['analyst@demo.local', 'viewer@demo.local']) {
  const who = await signIn(email);
  const html = await (await who.get('/audit')).text();
  check(html.includes('>Bu sayfayı görme yetkiniz yok.</p>'), `${email} gets the forbidden state`);
  const csv = await who.get('/audit/export');
  check(csv.status === 403, `${email} cannot export (${csv.status})`);
}

// [task, action, actor, project-scoped?, label shown in the table]
const expected: Array<[string, string, string, boolean, string]> = [
  ['T26', 'report.create', 'analyst@demo.local', true, 'Rapor oluşturuldu'],
  ['T26', 'report.run', 'analyst@demo.local', true, 'Rapor çalıştırıldı'],
  ['T27', 'report.refine', 'analyst@demo.local', true, 'Rapor düzenlendi'],
  ['T27', 'report.refine_block', 'analyst@demo.local', true, 'Bölüm düzenlendi'],
  ['T27', 'report.revert', 'analyst@demo.local', true, 'Sürüme dönüldü'],
  ['T27', 'report.save', 'analyst@demo.local', true, 'Rapor kaydedildi'],
  ['T27', 'verified_query.insert', 'admin@demo.local', true, 'Doğrulanmış sorgu eklendi'],
  ['T28', 'report.run', 'viewer@demo.local', true, 'Rapor çalıştırıldı'],
  ['T28', 'report.export', 'viewer@demo.local', true, 'Dışa aktarıldı'],
  ['T28', 'schedule.insert', 'analyst@demo.local', true, 'Zamanlama eklendi'],
  ['T29', 'data_source.ingest', 'admin@demo.local', true, 'Veri yüklendi'],
  ['T29', 'data_source.profile', 'admin@demo.local', true, 'Veri profillendi'],
  ['T30', 'admin.invite_user', 'admin@demo.local', false, 'Kullanıcı davet edildi'],
  ['T30', 'member.project_role_insert', 'admin@demo.local', true, 'Proje rolü verildi'],
  ['T30', 'member.project_role_update', 'admin@demo.local', true, 'Proje rolü değişti'],
  ['T30', 'member.project_role_delete', 'admin@demo.local', true, 'Proje rolü kaldırıldı'],
  ['T30', 'member.org_role_change', 'admin@demo.local', false, 'Organizasyon rolü değişti'],
  ['T30', 'admin.deactivate_user', 'admin@demo.local', false, 'Kullanıcı devre dışı bırakıldı'],
];
for (const [task, action, email, scoped, label] of expected) {
  const params = new URLSearchParams({ action, user: idOf(email), ...(scoped ? { project: neko!.id } : {}) });
  const { count } = await owner.client.from('audit_log').select('id', { count: 'exact', head: true })
    .eq('action', action).eq('actor_id', idOf(email)).match(scoped ? { project_id: neko!.id } : {});
  const html = await (await owner.get(`/audit?${params}`)).text();
  const shown = html.includes(`>${label}</button>`) && html.includes(`>${nameOf(email)}</td>`) && (!scoped || html.includes(`>${neko!.name}</td>`));
  check((count ?? 0) > 0 && shown && html.includes(`${(count ?? 0).toLocaleString('tr-TR')} kayıt`),
    `${task} ${action} by ${email}${scoped ? ' in Neko Parts' : ''}: ${count} row(s), shown on the filtered page`);
}

const activity = await (await owner.get('/audit?view=activity')).text();
const { data: rpc } = await owner.client.rpc('audit_activity', {
  p_from: new Date(Date.now() - 30 * 86_400_000).toISOString(), p_to: new Date(Date.now() + 60_000).toISOString(), p_project_id: null,
});
const analystRow = (rpc as Array<Record<string, number | string>>).find((r) => r.user_id === idOf('analyst@demo.local'));
check(Boolean(analystRow) && Number(analystRow!.created) > 0 && activity.includes(`>${nameOf('analyst@demo.local')}</th>`),
  `activity view lists the analyst (created ${analystRow?.created}, runs ${analystRow?.runs}, refined ${analystRow?.refined}, exported ${analystRow?.exported}, received ${analystRow?.received})`);

const before = new Date().toISOString();
const exportRes = await owner.get(`/audit/export?action=report.create&project=${neko!.id}`);
const bytes = new Uint8Array(await exportRes.arrayBuffer());
const bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf; // text() would strip it
const csv = new TextDecoder().decode(bytes);
const lines = csv.trim().split('\r\n');
const { count: creates } = await owner.client.from('audit_log').select('id', { count: 'exact', head: true }).eq('action', 'report.create').eq('project_id', neko!.id);
check(exportRes.status === 200 && bom && csv.startsWith('id,at,actor_id') && lines.length - 1 === creates,
  `CSV export: ${exportRes.status}, ${lines.length - 1} rows (log has ${creates}), ${exportRes.headers.get('content-disposition')}`);
const { data: exportAudit } = await owner.client.from('audit_log').select('actor_id, project_id, details').eq('action', 'audit.export').gte('at', before);
check(exportAudit?.length === 1 && exportAudit[0]!.actor_id === owner.userId && exportAudit[0]!.project_id === neko!.id
  && (exportAudit[0]!.details as { rows: number }).rows === creates, 'the export is audited with actor, project, filters and row count');

console.log(failures.length === 0 ? '\naudit checks passed' : `\n${failures.length} check(s) failed`);
process.exit(failures.length === 0 ? 0 : 1);
