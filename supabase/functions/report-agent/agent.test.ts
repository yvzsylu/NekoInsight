import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1';
import type { AuditEvent } from '../_shared/audit.ts';
import { createClient, postgres } from '../_shared/deps.ts';
import { AppError } from '../_shared/errors.ts';
import { closeInternalPool, getInternalPool } from '../_shared/executor.ts';
import { MockProvider } from '../_shared/llm/index.ts';
import { requireProjectRole } from '../_shared/permissions.ts';
import type { PlannedSpec } from '../_shared/schemas.ts';
import { type AgentContext, describeContext, loadContext } from './context.ts';
import { runCreateJob, sourceExecutor } from './create.ts';
import { createReportRecords } from './store.ts';

const dbUrl = Deno.env.get('SUPABASE_DB_URL');
const NEKO = 'a1b2c3d4-0001-4000-8000-000000000001';
const opts = { ignore: !dbUrl, sanitizeResources: false, sanitizeOps: false };

const narration = {
  narrative: 'Toplam net satış hesaplandı.',
  suggestions: ['Geçen yılla karşılaştır', 'Sadece ilk 10'],
};

function spec(context: AgentContext, blocks: PlannedSpec['blocks'], extra: Partial<PlannedSpec> = {}): PlannedSpec {
  return {
    title: 'Test raporu',
    question: 'q',
    dataSourceId: context.sources[0]!.id,
    assumptions: ['Net satış KDV hariç'],
    blocks,
    ...extra,
  };
}

const totalKpi = (sql: string) => ({
  id: 'total',
  type: 'kpi' as const,
  label: 'Toplam',
  sql,
  valueColumn: 'total',
  format: 'currency' as const,
});

interface Harness {
  pool: ReturnType<typeof getInternalPool>;
  admin: ReturnType<typeof postgres>;
  userId: string;
  context: AgentContext;
  audits: AuditEvent[];
  created: string[];
  run: (
    provider: MockProvider,
    question?: string,
  ) => ReturnType<typeof runCreateJob> extends Promise<infer R>
    ? Promise<{ outcome: R; runId: string; reportId: string }>
    : never;
}

async function harness(role: 'analyst' | 'project_admin' = 'analyst'): Promise<Harness> {
  const pool = getInternalPool(dbUrl!);
  const admin = postgres(dbUrl!, { max: 1, onnotice: () => {} });
  const [user] = await admin`select id from public.profiles where email = ${
    role === 'analyst' ? 'analyst@demo.local' : 'admin@demo.local'
  }`;
  const context = await loadContext(pool, NEKO, role, '2026-12-09');
  const audits: AuditEvent[] = [];
  const created: string[] = [];
  const h: Harness = {
    pool,
    admin,
    userId: user!.id,
    context,
    audits,
    created,
    run: (async (provider: MockProvider, question = 'Toplam net satış nedir?') => {
      const ids = await createReportRecords(pool, {
        projectId: NEKO,
        ownerId: user!.id,
        question,
        dataSourceId: context.sources[0]!.id,
      });
      created.push(ids.reportId);
      const outcome = await runCreateJob({
        pool,
        provider,
        execute: sourceExecutor(dbUrl!, 100, 5_000),
        audit: (e) => (audits.push(e), Promise.resolve()),
        rowCap: 100,
        modelTier: 'smart',
      }, { ids, context, question, userId: user!.id });
      return { outcome, runId: ids.runId, reportId: ids.reportId };
    }) as Harness['run'],
  };
  return h;
}

async function cleanup(h: Harness) {
  if (h.created.length > 0) await h.admin`delete from public.reports where id in ${h.admin(h.created)}`;
  await h.admin.end();
  await closeInternalPool();
}

Deno.test({ name: 'create: happy path persists spec, results, steps and audit', ...opts }, async () => {
  const h = await harness();
  try {
    const provider = new MockProvider({
      responders: {
        'report.plan': () =>
          spec(h.context, [
            totalKpi('select round(sum(net_amount)::numeric, 2) as total from order_lines'),
            {
              id: 'by_month',
              type: 'chart',
              title: 'Aylık net satış',
              chart: 'line',
              x: 'month',
              y: ['net'],
              sql:
                "select date_trunc('month', order_date)::date as month, round(sum(net_amount)::numeric, 2) as net from order_lines group by 1 order by 1",
            },
          ]),
        'report.narrate': () => narration,
      },
    });
    const { outcome, runId, reportId } = await h.run(provider);
    assertEquals(outcome?.status, 'succeeded');
    const [run] = await h
      .admin`select status, steps, result, rows_read::int, llm_tokens from public.report_runs where id = ${runId}`;
    assertEquals(run!.status, 'succeeded');
    assertEquals((run!.steps as Array<{ key: string; status: string }>).map((s) => `${s.key}:${s.status}`), [
      'understand:done',
      'plan:done',
      'execute:done',
      'narrate:done',
      'save:done',
    ]);
    const blocks =
      (run!.result as { blocks: Array<{ blockId: string; rowCount: number; rows: Array<Record<string, unknown>> }> })
        .blocks;
    assertEquals(blocks.map((b) => b.blockId), ['total', 'by_month']);
    assertEquals(blocks[1]!.rowCount, 24);
    assert(Number(blocks[0]!.rows[0]!.total) > 1_000_000);
    assert(run!.llm_tokens > 0);
    const [version] = await h
      .admin`select spec, change_summary from public.report_versions where report_id = ${reportId} and version = 1`;
    assertEquals((version!.spec as { narrative: string }).narrative, narration.narrative);
    assertEquals(version!.change_summary, 'İlk sürüm');
    const [report] = await h.admin`select title from public.reports where id = ${reportId}`;
    assertEquals(report!.title, 'Test raporu');
    assertEquals(h.audits.map((a) => a.action), ['report.create', 'query.execute', 'query.execute']);
    assertEquals(h.audits[0]?.details?.model, 'smart');
  } finally {
    await cleanup(h);
  }
});

Deno.test({ name: 'create: ambiguous question ends in a clarification without running SQL', ...opts }, async () => {
  const h = await harness();
  try {
    const provider = new MockProvider({
      responders: {
        'report.plan': () =>
          spec(h.context, [], { clarification: { question: 'Hangi dönem?', options: ['Son 3 ay', 'Bu yıl'] } }),
      },
    });
    const { outcome, runId } = await h.run(provider, 'Performans nasıl?');
    assertEquals(outcome?.status, 'needs_clarification');
    const [run] = await h.admin`select status, steps from public.report_runs where id = ${runId}`;
    assertEquals(run!.status, 'needs_clarification');
    assertEquals((run!.steps as Array<{ key: string }>).some((s) => s.key === 'execute'), false);
    assertEquals(provider.calls.map((c) => c.name), ['report.plan']);
  } finally {
    await cleanup(h);
  }
});

Deno.test({ name: 'create: a failing query is repaired (typo and wrong alias)', ...opts }, async () => {
  const h = await harness();
  try {
    let repairs = 0;
    const provider = new MockProvider({
      responders: {
        'report.plan': () =>
          spec(h.context, [
            totalKpi('select sum(net_amout) as total from order_lines'),
            {
              id: 'cities',
              type: 'table',
              title: 'Şehirler',
              sql: 'select city, count(*) as n from dealers group by 1',
              columns: ['city', 'dealer_count'],
            },
          ]),
        'report.repair': (request) => {
          repairs += 1;
          const text = request.messages[0]!.text;
          return text.includes('Block "total"')
            ? { sql: 'select sum(net_amount) as total from order_lines' }
            : { sql: 'select city, count(*) as dealer_count from dealers group by 1 order by 2 desc' };
        },
        'report.narrate': () => narration,
      },
    });
    const { outcome, runId } = await h.run(provider);
    assertEquals(outcome?.status, 'succeeded');
    assertEquals(repairs, 2);
    assertEquals(outcome!.results.map((r) => [r.blockId, r.repairs.length, r.error ?? 'ok']), [['total', 1, 'ok'], [
      'cities',
      1,
      'ok',
    ]]);
    assert(outcome!.results[0]!.repairs[0]!.error.includes('net_amout'));
    assertEquals(outcome!.spec.blocks[0]!.sql, 'select sum(net_amount) as total from order_lines');
    const [run] = await h.admin`select steps from public.report_runs where id = ${runId}`;
    assert(
      (run!.steps as Array<{ key: string; detail?: string }>).some((s) =>
        s.key === 'repair' && s.detail === '2 repairs'
      ),
    );
  } finally {
    await cleanup(h);
  }
});

Deno.test({ name: 'create: repair gives up after two attempts and the run fails', ...opts }, async () => {
  const h = await harness();
  try {
    const provider = new MockProvider({
      responders: {
        'report.plan': () => spec(h.context, [totalKpi('select sum(nope) as total from order_lines')]),
        'report.repair': () => ({ sql: 'select sum(still_nope) as total from order_lines' }),
      },
    });
    const { outcome, runId } = await h.run(provider);
    assertEquals(outcome?.status, 'failed');
    assertEquals(outcome!.results[0]!.repairs.length, 2);
    assert(outcome!.results[0]!.error?.includes('still_nope'));
    const [run] = await h.admin`select status, error from public.report_runs where id = ${runId}`;
    assertEquals(run, { status: 'failed', error: 'No query could be run' });
    assertEquals(provider.calls.filter((c) => c.name === 'report.repair').length, 2);
  } finally {
    await cleanup(h);
  }
});

Deno.test({ name: 'create: a viewer is forbidden', ...opts }, async () => {
  const url = Deno.env.get('SUPABASE_URL')!;
  const secret = Deno.env.get('SUPABASE_SECRET_KEY')!;
  const client = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const sql = postgres(dbUrl!, { max: 1, onnotice: () => {} });
  try {
    const [viewer] = await sql`select id from public.profiles where email = 'viewer@demo.local'`;
    await assertRejects(() => requireProjectRole(client, viewer!.id, NEKO, 'analyst'), AppError, 'Requires analyst');
    const [analyst] = await sql`select id from public.profiles where email = 'analyst@demo.local'`;
    assertEquals(await requireProjectRole(client, analyst!.id, NEKO, 'analyst'), 'analyst');
  } finally {
    await sql.end();
  }
});

Deno.test(
  { name: 'create: sensitive columns are hidden from analysts and blocked by the guard', ...opts },
  async () => {
    const h = await harness('analyst');
    try {
      const text = describeContext(h.context);
      for (const column of ['unit_cost', 'tax_number', 'contact_phone', 'contact_name']) {
        assertEquals(
          text.includes(column),
          false,
          column,
        );
      }
      assert(text.includes('net_amount'));
      const provider = new MockProvider({
        responders: {
          'report.plan': () => spec(h.context, [totalKpi('select sum(unit_cost) as total from products')]),
          'report.repair': () => ({ sql: 'select sum(unit_cost) as total from products' }),
        },
      });
      const { outcome } = await h.run(provider, 'Toplam maliyet nedir?');
      assertEquals(outcome?.status, 'failed');
      assert(outcome!.results[0]!.error?.includes('sensitive'));
    } finally {
      await cleanup(h);
    }
    const adminView = await harness('project_admin');
    try {
      assert(describeContext(adminView.context).includes('unit_cost'));
    } finally {
      await cleanup(adminView);
    }
  },
);
