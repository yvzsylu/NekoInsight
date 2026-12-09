/**
 * Permission matrix across every Edge Function, against `supabase functions serve`
 * with LLM_PROVIDER=mock. Run with `make test-integration` (scripts/test-integration.sh).
 */
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { postgres } from '../_shared/deps.ts';

const enabled = Deno.env.get('NEKOINSIGHT_INTEGRATION') === '1';
const url = Deno.env.get('SUPABASE_URL')!;
const publishable = Deno.env.get('SUPABASE_PUBLISHABLE_KEY')!;
const secretKey = Deno.env.get('SUPABASE_SECRET_KEY')!;
const password = Deno.env.get('DEMO_PASSWORD')!;
const dbUrl = Deno.env.get('SUPABASE_DB_URL')!;
const NEKO = 'a1b2c3d4-0001-4000-8000-000000000001';
const FUNCTIONS = [
  'report-agent',
  'run-report',
  'export-report',
  'ingest-file',
  'connect-source',
  'profile-source',
  'admin',
];

type Json = Record<string, unknown>;

async function signIn(email: string): Promise<string> {
  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: publishable, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`sign-in failed for ${email}: ${res.status}`);
  return (await res.json()).access_token as string;
}

async function call(
  fn: string,
  headers: Record<string, string>,
  body: unknown,
): Promise<{ status: number; json: Json }> {
  const res = await fetch(`${url}/functions/v1/${fn}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json: Json = {};
  try {
    json = JSON.parse(text);
  } catch {
    json = { text };
  }
  return { status: res.status, json };
}

const user = (token: string) => ({ apikey: publishable, Authorization: `Bearer ${token}` });

Deno.test({
  name: 'integration: permission matrix across all functions (mock LLM)',
  ignore: !enabled,
  sanitizeResources: false,
  sanitizeOps: false,
}, async (t) => {
  const sql = postgres(dbUrl, { max: 1, onnotice: () => {} });
  const created: string[] = [];
  const [foodsRow] = await sql`select id from public.profiles where email = 'foods@demo.local'`;
  const foodsId = foodsRow!.id as string;
  const [source] = await sql`select id from public.data_sources where project_id = ${NEKO} order by created_at limit 1`;

  /** Waits for a run to leave queued/running. */
  async function settle(runId: string): Promise<string> {
    for (let i = 0; i < 100; i++) {
      const [run] = await sql`select status from public.report_runs where id = ${runId}`;
      if (run && !['queued', 'running'].includes(run.status as string)) return run.status as string;
      await new Promise((r) => setTimeout(r, 150));
    }
    throw new Error(`run ${runId} did not finish`);
  }

  try {
    const tokens = {
      admin: await signIn('admin@demo.local'),
      analyst: await signIn('analyst@demo.local'),
      viewer: await signIn('viewer@demo.local'),
      foods: await signIn('foods@demo.local'),
    };
    let reportId = '';
    let viewerRunId = '';
    let exportBlock = '';

    await t.step('no credentials → 401 everywhere; the secret key alone never passes', async () => {
      for (const fn of FUNCTIONS) {
        assertEquals((await call(fn, { apikey: publishable }, {})).status, 401, fn);
        assertEquals(
          (await call(fn, { apikey: secretKey }, {})).status,
          401,
          `${fn} (secret key without caller secret)`,
        );
      }
    });

    await t.step('report-agent create: analyst+ of the project only', async () => {
      const ask = { action: 'create', projectId: NEKO, question: 'Bu yıl aylık net satışlar nasıl?' };
      assertEquals((await call('report-agent', user(tokens.viewer), ask)).status, 403);
      assertEquals((await call('report-agent', user(tokens.foods), ask)).status, 403);
      const res = await call('report-agent', user(tokens.analyst), ask);
      assertEquals(res.status, 202, JSON.stringify(res.json));
      reportId = res.json.reportId as string;
      created.push(reportId);
      assertEquals(await settle(res.json.runId as string), 'succeeded');
    });

    await t.step('refine and revert: owner or project admin; viewers and other projects are refused', async () => {
      const refine = { action: 'refine', reportId, instruction: 'Sadece ilk 5' };
      assertEquals((await call('report-agent', user(tokens.viewer), refine)).status, 403);
      assertEquals((await call('report-agent', user(tokens.foods), refine)).status, 403);
      const byAdmin = await call('report-agent', user(tokens.admin), refine);
      assertEquals(byAdmin.status, 202, JSON.stringify(byAdmin.json));
      assertEquals(byAdmin.json.version, 2);
      assertEquals(await settle(byAdmin.json.runId as string), 'succeeded');
      const revert = await call('report-agent', user(tokens.analyst), { action: 'revert', reportId, version: 1 });
      assertEquals(revert.status, 202);
      assertEquals(revert.json.version, 3);
      assertEquals(await settle(revert.json.runId as string), 'succeeded');
    });

    await t.step('run-report: drafts are invisible to viewers until saved', async () => {
      assertEquals((await call('run-report', user(tokens.viewer), { reportId })).status, 404);
      const save = await fetch(`${url}/rest/v1/reports?id=eq.${reportId}`, {
        method: 'PATCH',
        headers: { ...user(tokens.analyst), 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ is_saved: true }),
      });
      assertEquals(save.status, 204);
      const run = await call('run-report', user(tokens.viewer), { reportId });
      assertEquals(run.status, 200, JSON.stringify(run.json));
      assertEquals(run.json.status, 'succeeded');
      assert(typeof run.json.narrative === 'string');
      viewerRunId = run.json.runId as string;
      const blocks = run.json.blocks as { id: string; type: string }[];
      exportBlock = blocks.find((b) => b.type !== 'kpi')?.id ?? '';
      assert(exportBlock, 'the mock plan has a table or chart block');
      assertEquals((await call('run-report', user(tokens.foods), { reportId })).status, 403);
    });

    await t.step('export-report: project members only, audited', async () => {
      const body = { runId: viewerRunId, blockId: exportBlock };
      assertEquals((await call('export-report', user(tokens.viewer), body)).status, 200);
      assertEquals((await call('export-report', user(tokens.foods), body)).status, 403);
      const [audit] = await sql`select count(*)::int as n from public.audit_log
        where action = 'report.export' and entity_id = ${viewerRunId}`;
      assertEquals(audit!.n, 1);
    });

    await t.step('data source functions: project admins only', async () => {
      const ingest = {
        projectId: NEKO,
        path: `${NEKO}/x.csv`,
        dataSourceName: 'x',
        tableName: 'x',
        replace: false,
      };
      const connect = { projectId: NEKO, name: 'x', connectionUrl: 'postgresql://u:p@db:5432/x' };
      for (const who of ['analyst', 'viewer', 'foods'] as const) {
        assertEquals((await call('ingest-file', user(tokens[who]), ingest)).status, 403, `ingest ${who}`);
        assertEquals((await call('connect-source', user(tokens[who]), connect)).status, 403, `connect ${who}`);
        assertEquals(
          (await call('profile-source', user(tokens[who]), { dataSourceId: source!.id })).status,
          403,
          `profile ${who}`,
        );
      }
    });

    await t.step('admin: org admins only; a granted role takes effect across functions', async () => {
      const grant = { action: 'grant_project_role', userId: foodsId, projectId: NEKO, role: 'viewer' };
      assertEquals((await call('admin', user(tokens.analyst), grant)).status, 403);
      assertEquals((await call('admin', user(tokens.viewer), grant)).status, 403);
      {
        const g = await call('admin', user(tokens.admin), grant);
        assertEquals(g.status, 200, JSON.stringify(g.json));
      }
      try {
        {
          const r = await call('run-report', user(tokens.foods), { reportId, narrate: false });
          assertEquals(r.status, 200, JSON.stringify(r.json));
        }
        const refine = { action: 'refine', reportId, instruction: 'Sadece ilk 5 bayi' };
        assertEquals((await call('report-agent', user(tokens.foods), refine)).status, 403);
      } finally {
        const revoke = { action: 'revoke_project_role', userId: foodsId, projectId: NEKO };
        assertEquals((await call('admin', user(tokens.admin), revoke)).status, 200);
      }
      assertEquals((await call('run-report', user(tokens.foods), { reportId, narrate: false })).status, 403);
    });
  } finally {
    await sql`delete from public.project_members where project_id = ${NEKO} and user_id = ${foodsId}`;
    if (created.length > 0) await sql`delete from public.reports where id in ${sql(created)}`;
    await sql.end();
  }
});
