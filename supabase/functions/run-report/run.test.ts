import { assert, assertEquals, assertThrows } from 'jsr:@std/assert@1';
import { postgres } from '../_shared/deps.ts';
import { AppError } from '../_shared/errors.ts';
import { closeInternalPool, getInternalPool } from '../_shared/executor.ts';
import { MockProvider } from '../_shared/llm/index.ts';
import { canReadReport } from '../_shared/reports.ts';
import type { ReportBlock, ReportSpec } from '../_shared/schemas.ts';
import { loadContext } from '../report-agent/context.ts';
import { sourceExecutor } from '../report-agent/create.ts';
import { StepTracker } from '../report-agent/steps.ts';
import { publicBlocks, resolveActor } from './actor.ts';
import { isRunnable, rerunVersion } from './rerun.ts';

const dbUrl = Deno.env.get('SUPABASE_DB_URL');
const NEKO = 'a1b2c3d4-0001-4000-8000-000000000001';
const R = '00000000-0000-4000-8000-0000000000aa';
const S = '00000000-0000-4000-8000-0000000000bb';

const kpi: ReportBlock = {
  id: 'total',
  type: 'kpi',
  label: 'Toplam',
  format: 'currency',
  valueColumn: 'total',
  sql: 'select round(sum(net_amount)::numeric, 2) as total from order_lines',
};
const table: ReportBlock = {
  id: 'cities',
  type: 'table',
  title: 'Şehirler',
  columns: ['city', 'dealers'],
  sql: 'select city, count(*) as dealers from dealers group by city order by 2 desc, 1',
};
const phones: ReportBlock = {
  id: 'phones',
  type: 'table',
  title: 'Telefonlar',
  columns: ['dealer_name', 'contact_phone'],
  sql: 'select dealer_name, contact_phone from dealers order by 1',
};

Deno.test('resolveActor: users act for themselves, the server only for an active schedule owner', () => {
  const user = { mode: 'user' as const, userId: 'u1', email: null };
  const secret = { mode: 'secret' as const };
  const schedule = { id: S, reportId: R, ownerId: 'owner', active: true };
  assertEquals(resolveActor(user, { reportId: R }, undefined), { userId: 'u1', trigger: 'user', scheduleId: null });
  assertThrows(() => resolveActor(user, { reportId: R, scheduleId: S }, schedule), AppError, 'scheduled runs only');
  assertThrows(() => resolveActor(secret, { reportId: R }, undefined), AppError, 'need a scheduleId');
  assertThrows(() => resolveActor(secret, { reportId: R, scheduleId: S }, undefined), AppError, 'not found');
  assertThrows(() => resolveActor(secret, { reportId: 'other', scheduleId: S }, schedule), AppError, 'not found');
  assertThrows(
    () => resolveActor(secret, { reportId: R, scheduleId: S }, { ...schedule, active: false }),
    AppError,
    'not active',
  );
  assertEquals(resolveActor(secret, { reportId: R, scheduleId: S }, schedule), {
    userId: 'owner',
    trigger: 'schedule',
    scheduleId: S,
  });
});

Deno.test('canReadReport mirrors public.can_read_report', () => {
  const saved = { ownerId: 'o', isSaved: true };
  const draft = { ownerId: 'o', isSaved: false };
  assert(canReadReport('viewer', saved, 'x'));
  assert(!canReadReport('viewer', draft, 'x'));
  assert(!canReadReport('viewer', draft, 'o')); // a demoted owner loses their drafts
  assert(canReadReport('analyst', draft, 'o'));
  assert(!canReadReport('analyst', draft, 'x'));
  assert(canReadReport('project_admin', draft, 'x'));
  assert(!canReadReport(null, saved, 'o'));
});

Deno.test('publicBlocks drops SQL and attaches results; isRunnable', () => {
  const spec: ReportSpec = { title: 't', question: 'q', dataSourceId: R, assumptions: [], blocks: [kpi] };
  const out = publicBlocks(spec, [{
    blockId: 'total',
    sql: kpi.sql,
    columns: [],
    rows: [{ total: 1 }],
    rowCount: 1,
    truncated: false,
    durationMs: 1,
    repairs: [],
  }]);
  assertEquals('sql' in out[0]!, false);
  assertEquals(out[0]!.result?.rows, [{ total: 1 }]);
  assert(isRunnable(spec));
  assert(!isRunnable({ ...spec, blocks: [] }));
});

Deno.test({
  name: 'rerun: fresh results without repair; a viewer cannot read sensitive columns of a saved report',
  ignore: !dbUrl,
  sanitizeResources: false,
  sanitizeOps: false,
}, async () => {
  const pool = getInternalPool(dbUrl!);
  try {
    const context = await loadContext(pool, NEKO, 'viewer', '2026-12-09');
    const spec: ReportSpec = {
      title: 'Bayiler',
      question: 'q',
      dataSourceId: context.sources[0]!.id,
      assumptions: [],
      blocks: [kpi, table, phones],
    };
    const provider = new MockProvider({ responders: {} });
    const steps = new StepTracker(() => Promise.resolve());
    const outcome = await rerunVersion(
      { provider, steps, rowCap: 100, execute: sourceExecutor(dbUrl!, 100, 5_000) },
      context,
      spec,
      false,
    );
    assertEquals(outcome.status, 'succeeded');
    assertEquals(outcome.results.map((r) => !r.error), [true, true, false]);
    assert(outcome.results[2]!.error!.includes('sensitive'));
    assertEquals(provider.calls.length, 0); // no repair, no narration
    assertEquals(steps.steps.find((s) => s.key === 'narrate')?.status, 'skipped');

    const gone = await rerunVersion(
      {
        provider,
        steps: new StepTracker(() => Promise.resolve()),
        rowCap: 100,
        execute: sourceExecutor(dbUrl!, 100, 5_000),
      },
      context,
      { ...spec, dataSourceId: R },
      false,
    );
    assertEquals(gone.status, 'failed');
  } finally {
    await closeInternalPool();
  }
});

// --- HTTP: the served functions (make up) --------------------------------------
const url = Deno.env.get('SUPABASE_URL');
const publishable = Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
const secretKey = Deno.env.get('SUPABASE_SECRET_KEY');
const password = Deno.env.get('DEMO_PASSWORD');

function callerSecret(): string | undefined {
  try {
    return Deno.readTextFileSync(new URL('../.env', import.meta.url)).match(/^N8N_CALLER_SECRET=(.+)$/m)?.[1]?.trim();
  } catch {
    return undefined;
  }
}
const n8nSecret = callerSecret();

async function signIn(email: string): Promise<string> {
  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: publishable!, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`sign-in failed for ${email}: ${res.status}`);
  return body.access_token as string;
}

function asUser(token: string) {
  return { apikey: publishable!, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

function asServer(secret: string) {
  return { apikey: secretKey!, 'x-nekoinsight-caller': secret, 'Content-Type': 'application/json' };
}

async function post(fn: string, headers: Record<string, string>, body: unknown) {
  const res = await fetch(`${url}/functions/v1/${fn}`, { method: 'POST', headers, body: JSON.stringify(body) });
  // Keep the BOM (res.text() would strip it).
  const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(await res.arrayBuffer());
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text);
  } catch {
    // CSV body
  }
  return { status: res.status, text, json, headers: res.headers };
}

Deno.test({
  name: 'HTTP: rerun, export, refine denial and scheduled delivery',
  ignore: !(dbUrl && url && publishable && secretKey && password && n8nSecret),
  sanitizeResources: false,
  sanitizeOps: false,
}, async (t) => {
  // Fresh ids per run: audit rows of earlier runs stay (append-only) and must not be counted.
  const R = crypto.randomUUID();
  const S = crypto.randomUUID();
  const sql = postgres(dbUrl!, { max: 1, onnotice: () => {} });
  const [analyst] = await sql`select id from public.profiles where email = 'analyst@demo.local'`;
  const [viewer] = await sql`select id from public.profiles where email = 'viewer@demo.local'`;
  const [source] = await sql`select id from public.data_sources where project_id = ${NEKO} order by created_at limit 1`;
  const spec: ReportSpec = {
    title: 'Şehir bazında bayiler',
    question: 'Hangi şehirde kaç bayi var?',
    dataSourceId: source!.id,
    assumptions: [],
    blocks: [kpi, table],
  };
  await sql`insert into public.reports (id, project_id, owner_id, title, is_saved)
    values (${R}, ${NEKO}, ${analyst!.id}, ${spec.title}, true)`;
  await sql`insert into public.report_versions (report_id, version, instruction, spec, created_by)
    values (${R}, 1, ${spec.question}, ${sql.json(spec as never)}, ${analyst!.id})`;
  try {
    const viewerToken = await signIn('viewer@demo.local');
    let viewerRun = '';

    await t.step('viewer reruns a saved report with fresh data (no SQL in the answer)', async () => {
      const res = await post('run-report', asUser(viewerToken), { reportId: R, narrate: false });
      assertEquals(res.status, 200, res.text);
      assertEquals(res.json.status, 'succeeded');
      assert(!res.text.includes('select '));
      viewerRun = res.json.runId as string;
      const [run] =
        await sql`select triggered_by, triggered_by_user, status from public.report_runs where id = ${viewerRun}`;
      assertEquals(run, { triggered_by: 'user', triggered_by_user: viewer!.id, status: 'succeeded' });
    });

    await t.step('viewer cannot refine', async () => {
      const res = await post('report-agent', asUser(viewerToken), {
        action: 'refine',
        reportId: R,
        instruction: 'Sadece İzmir',
      });
      assertEquals(res.status, 403);
    });

    await t.step('viewer exports the table as CSV, audited; a KPI cannot be exported', async () => {
      const res = await post('export-report', asUser(viewerToken), { runId: viewerRun, blockId: 'cities' });
      assertEquals(res.status, 200, res.text);
      assert(res.headers.get('content-type')?.startsWith('text/csv'));
      assert(res.text.startsWith('﻿city,dealers\r\n'));
      assert(res.headers.get('content-disposition')?.includes('sehir-bazinda-bayiler-cities.csv'));
      const [audit] = await sql`select actor_id, details from public.audit_log
        where action = 'report.export' and entity_id = ${viewerRun} order by id desc limit 1`;
      assertEquals(audit?.actor_id, viewer!.id);
      assertEquals((audit?.details as { blockId: string }).blockId, 'cities');
      assertEquals(
        (await post('export-report', asUser(viewerToken), { runId: viewerRun, blockId: 'total' })).status,
        400,
      );
    });

    await t.step('server calls need the caller secret and a schedule', async () => {
      assertEquals((await post('run-report', asServer('x'.repeat(40)), { reportId: R, scheduleId: S })).status, 401);
      assertEquals((await post('run-report', asServer(n8nSecret!), { reportId: R })).status, 400);
      assertEquals((await post('run-report', asServer(n8nSecret!), { reportId: R, scheduleId: S })).status, 404);
      assertEquals(
        (await post('export-report', asServer(n8nSecret!), { runId: viewerRun, blockId: 'cities' })).status,
        403,
      );
    });

    await t.step('scheduled delivery: due → run as owner → export → mark sent', async () => {
      await sql`insert into public.report_schedules (id, report_id, owner_id, frequency, run_at_local)
        values (${S}, ${R}, ${analyst!.id}, 'daily', '08:00')`;
      await sql`update public.report_schedules set next_run_at = now() - interval '1 minute' where id = ${S}`;
      const rpc = (name: string, args: unknown) =>
        fetch(`${url}/rest/v1/rpc/${name}`, {
          method: 'POST',
          headers: { apikey: secretKey!, 'Content-Type': 'application/json' },
          body: JSON.stringify(args),
        }).then(async (r) => ({ status: r.status, json: await r.json() }));
      const due = await rpc('due_schedules', {});
      assertEquals(due.status, 200);
      const mine = (due.json as { schedule_id: string; owner_email: string }[]).find((d) => d.schedule_id === S);
      assertEquals(mine?.owner_email, 'analyst@demo.local');
      const anonDue = await fetch(`${url}/rest/v1/rpc/due_schedules`, {
        method: 'POST',
        headers: { apikey: publishable!, 'Content-Type': 'application/json' },
        body: '{}',
      });
      assert(anonDue.status === 401 || anonDue.status === 403 || anonDue.status === 404, String(anonDue.status));

      const run = await post('run-report', asServer(n8nSecret!), { reportId: R, scheduleId: S, narrate: false });
      assertEquals(run.status, 200, run.text);
      const [row] = await sql`select triggered_by, triggered_by_user from public.report_runs where id = ${run.json
        .runId as string}`;
      assertEquals(row, { triggered_by: 'schedule', triggered_by_user: analyst!.id });
      const csv = await post('export-report', asServer(n8nSecret!), { runId: run.json.runId, blockId: 'cities' });
      assertEquals(csv.status, 200);

      const sent = await rpc('mark_schedule_sent', { p_schedule_id: S });
      assertEquals(sent.status, 200);
      assert(new Date(sent.json as string).getTime() > Date.now());
      const [delivered] = await sql`select count(*)::int as n from public.audit_log
        where action = 'schedule.delivered' and entity_id = ${S}`;
      assertEquals(delivered!.n, 1);
      const [updates] = await sql`select count(*)::int as n from public.audit_log
        where action = 'schedule.update' and entity_id = ${S}`;
      assertEquals(updates!.n, 0); // bookkeeping updates are not audited twice
      assertEquals(
        (await rpc('due_schedules', {})).json.some((d: { schedule_id: string }) => d.schedule_id === S),
        false,
      );
    });
  } finally {
    await sql`delete from public.reports where id = ${R}`;
    await sql.end();
  }
});
