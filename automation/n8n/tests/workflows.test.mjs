// Runs the Code nodes of the n8n workflows with fake inputs and checks the workflow wiring.
// `node --test automation/n8n/tests` (make test-automation).
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const dir = new URL('../workflows/', import.meta.url).pathname;
const workflows = Object.fromEntries(
  readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => [f, JSON.parse(readFileSync(join(dir, f), 'utf8'))]),
);
const wf = (prefix) => Object.entries(workflows).find(([f]) => f.startsWith(prefix))[1];
const node = (w, name) => w.nodes.find((n) => n.name === name);

/** Evaluates a Code node ("run once for each item") with n8n's `$json`, `$input` and `$()` stand-ins. */
function runCode(w, name, json, others = {}) {
  const code = node(w, name).parameters.jsCode;
  const item = { json, binary: others.binary };
  const $ = (n) => ({ item: { json: others[n] }, first: () => ({ json: others[n] }) });
  return new Function('$json', '$input', '$', code)(json, { item }, $);
}

const settings = { apiUrl: 'http://api', consoleUrl: 'http://console', fromEmail: 'x', aiUsdPerMillionTokens: 0.5 };
const schedule = {
  schedule_id: 's1', report_id: 'r1', report_title: 'Ciro', owner_email: 'analyst@demo.local', frequency: 'weekly',
};
const result = (columns, rows) => ({ columns: columns.map((name) => ({ name, type: 'numeric' })), rows, rowCount: rows.length, truncated: false, error: null });

test('WF-01 email: KPI, narrative, table preview and the CSV block', () => {
  const run = {
    runId: 'run1', status: 'succeeded', title: 'Ciro <script>alert(1)</script>',
    narrative: 'İlk paragraf **önemli**.\n- madde bir\n- madde iki',
    blocks: [
      { id: 'k', type: 'kpi', label: 'Toplam', valueColumn: 'v', format: 'currency', result: result(['v'], [{ v: '1234567.8' }]) },
      { id: 'c', type: 'chart', title: 'Grafik', x: 'a', y: ['b'], result: result(['a', 'b'], [{ a: 'x', b: 1 }]) },
      { id: 't', type: 'table', title: 'Tablo', result: result(['bolge', 'ciro'], Array.from({ length: 12 }, (_, i) => ({ bolge: `B${i}`, ciro: i * 1000 }))) },
    ],
  };
  const { json } = runCode(wf('wf-01'), 'Build email', run, { 'Due schedules': schedule, Settings: settings });
  assert.equal(json.to, 'analyst@demo.local');
  assert.equal(json.scheduleId, 's1');
  assert.equal(json.exportBlockId, 't', 'a table wins over a chart');
  assert.match(json.subject, /^Zamanlanmış rapor: Ciro/);
  assert.ok(!json.html.includes('<script>'), 'report text is escaped');
  assert.match(json.html, /Ciro &lt;script&gt;/);
  assert.match(json.html, /₺1\.234\.568/);
  assert.match(json.html, /<strong>önemli<\/strong>/);
  assert.match(json.html, /<ul[^>]*><li>madde bir<\/li><li>madde iki<\/li><\/ul>/);
  assert.match(json.html, /Haftalık zamanlanmış rapor/);
  assert.match(json.html, /İlk 10 satır gösteriliyor/);
  assert.match(json.html, /href="http:\/\/console\/reports\/r1"/);
});

test('WF-01 email: a failed run is reported without an attachment', () => {
  const run = { status: 'failed', error: { code: 'query_failed' }, blocks: [] };
  const { json } = runCode(wf('wf-01'), 'Build email', run, { 'Due schedules': schedule, Settings: settings });
  assert.equal(json.exportBlockId, '');
  assert.match(json.subject, /çalıştırılamadı: Ciro$/);
  assert.match(json.html, /hata kodu: query_failed/);
});

test('WF-01 email: a run without a run id (rejected request) has nothing to export', () => {
  const { json } = runCode(wf('wf-01'), 'Build email', { error: { code: 'forbidden' } }, { 'Due schedules': schedule, Settings: settings });
  assert.equal(json.exportBlockId, '');
  assert.equal(json.runId, null);
});

test('WF-01 CSV name comes from Content-Disposition', () => {
  const binary = { csv: { fileName: 'csv.csv' } };
  const out = runCode(wf('wf-01'), 'Name CSV file', { headers: { 'content-disposition': 'attachment; filename="ciro-t.csv"' } }, { binary });
  assert.equal(out.binary.csv.fileName, 'ciro-t.csv');
});

test('WF-02 digest: counts, top reports and the cost estimate', () => {
  const org = {
    org_name: 'Neko <Demo>', admin_emails: ['a@x', 'o@x'], period_from: '2026-12-02T06:00:00Z', period_to: '2026-12-09T06:00:00Z',
    summary: { activeUsers: 4, reportsCreated: 2, runs: 10, failedRuns: 1, exports: 3, largeExports: 1, permissionDenied: 0, llmTokens: 2000000,
      topReports: [{ title: 'Ciro', project: 'Neko Parts', runs: 6 }] },
  };
  const { json } = runCode(wf('wf-02'), 'Build digest', org, { Settings: settings });
  assert.equal(json.to, 'a@x, o@x');
  assert.equal(json.subject, 'Haftalık özet: Neko <Demo>');
  assert.match(json.html, /Neko &lt;Demo&gt;/);
  assert.match(json.html, /\$1,00|1,00 \$/, '2M tokens at 0.5 USD per million');
  assert.match(json.html, /3 \(1 büyük\)/);
  assert.match(json.html, /1\. Ciro/);
  assert.match(json.html, /0,5 USD/);
});

test('WF-03 alert: wording per kind and recipients', () => {
  const alert = {
    audit_id: 7, kind: 'project_admin_granted', action: 'member.project_role_update', at: '2026-12-09T06:00:00Z',
    org_name: 'Neko Demo', project_name: 'Neko Parts', actor_email: 'admin@demo.local', subject_email: 'analyst@demo.local',
    details: { to: 'project_admin' }, admin_emails: ['admin@demo.local'],
  };
  const { json } = runCode(wf('wf-03'), 'Build alert', alert, { Settings: settings });
  assert.equal(json.to, 'admin@demo.local');
  assert.equal(json.subject, 'Güvenlik uyarısı: Proje yöneticisi yetkisi verildi');
  assert.match(json.html, /analyst@demo\.local artık Neko Parts proje yöneticisi/);
  const burst = runCode(wf('wf-03'), 'Build alert', { ...alert, kind: 'permission_denied_burst' }, { Settings: settings }).json;
  assert.match(burst.html, /admin@demo\.local 10 dakika içinde 5 kez/);
});

test('workflow wiring follows the security rules', () => {
  const all = JSON.stringify(workflows);
  assert.ok(!/sb_secret_|sb_publishable_|x-nekoinsight-caller":\s*"[^"]/.test(all), 'no keys or secrets in workflow JSON');
  for (const [file, w] of Object.entries(workflows)) {
    for (const n of w.nodes) {
      if (n.type === 'n8n-nodes-base.emailSend') assert.equal(n.credentials.smtp.name, 'Mailpit SMTP', `${file} ${n.name}`);
      if (n.type === 'n8n-nodes-base.httpRequest') {
        assert.equal(n.credentials.httpCustomAuth.name, 'NekoInsight server', `${file} ${n.name}`);
        assert.match(n.parameters.url, /^=\{\{ \$\('Settings'\)\.first\(\)\.json\.apiUrl \}\}\/(rest|functions)\/v1\//);
      }
      if (n.type === 'n8n-nodes-base.webhook') {
        assert.equal(n.parameters.authentication, 'headerAuth', `${file} webhook uses Header Auth`);
        assert.equal(n.parameters.path, 'neko-security-alert');
      }
    }
    for (const [from, out] of Object.entries(w.connections)) {
      assert.ok(node(w, from), `${file}: connection from unknown node ${from}`);
      for (const branch of out.main) for (const c of branch) assert.ok(node(w, c.node), `${file}: connection to unknown node ${c.node}`);
    }
  }
  const schedule = node(wf('wf-01'), 'Every 15 minutes').parameters.rule.interval[0];
  assert.deepEqual(schedule, { field: 'minutes', minutesInterval: 15 });
  const monday = node(wf('wf-02'), 'Monday 08:30').parameters.rule.interval[0];
  assert.deepEqual(monday, { field: 'weeks', triggerAtDay: [1], triggerAtHour: 8, triggerAtMinute: 30 });
});
