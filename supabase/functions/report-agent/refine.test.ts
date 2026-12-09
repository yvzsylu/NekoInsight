import { assert, assertEquals, assertThrows } from 'jsr:@std/assert@1';
import { postgres } from '../_shared/deps.ts';
import { AppError } from '../_shared/errors.ts';
import { closeInternalPool, getInternalPool } from '../_shared/executor.ts';
import { MockProvider } from '../_shared/llm/index.ts';
import { type PlannedSpec, RefinedSpec, type ReportBlock, type ReportSpec } from '../_shared/schemas.ts';
import { mockRefine } from './mock.ts';
import { assertCanChange } from './access.ts';
import { type AgentContext, loadContext } from './context.ts';
import { type JobDeps, type ReportJob, runCreateJob, runReportJob, sourceExecutor } from './create.ts';
import {
  blocksToRun,
  runBlockRefinePipeline,
  runClarificationPipeline,
  runRefinePipeline,
  runRevertPipeline,
} from './refine.ts';
import { createReportRecords, createVersionRecords, latestResults, loadReport, loadVersionSpec } from './store.ts';

const dbUrl = Deno.env.get('SUPABASE_DB_URL');
const NEKO = 'a1b2c3d4-0001-4000-8000-000000000001';
const opts = { ignore: !dbUrl, sanitizeResources: false, sanitizeOps: false };

const kpi: ReportBlock = {
  id: 'total',
  type: 'kpi',
  label: 'Toplam net satış',
  format: 'currency',
  valueColumn: 'total',
  sql: 'select round(sum(net_amount)::numeric, 2) as total from order_lines',
};
const monthly: ReportBlock = {
  id: 'by_month',
  type: 'chart',
  title: 'Aylık',
  chart: 'line',
  x: 'month',
  y: ['net'],
  sql:
    "select date_trunc('month', order_date)::date as month, round(sum(net_amount)::numeric, 2) as net from order_lines group by 1 order by 1",
};
const monthly2026: ReportBlock = {
  ...monthly,
  title: 'Aylık (2026)',
  sql:
    "select date_trunc('month', order_date)::date as month, round(sum(net_amount)::numeric, 2) as net from order_lines where order_date >= date '2026-01-01' group by 1 order by 1",
};
const regions: ReportBlock = {
  id: 'by_region',
  type: 'table',
  title: 'Bölgeler',
  columns: ['region', 'net'],
  sql:
    'select d.region, round(sum(o.net_amount)::numeric, 2) as net from order_lines o join dealers d using (dealer_id) group by 1 order by 2 desc',
};
const narration = { narrative: 'Analiz.', suggestions: ['Geçen yılla karşılaştır', 'Sadece ilk 10'] };

Deno.test('blocksToRun: only new, changed or result-less blocks run', () => {
  const base = { title: 't', question: 'q', dataSourceId: '00000000-0000-4000-8000-000000000001', assumptions: [] };
  const previous: ReportSpec = { ...base, blocks: [kpi, monthly] };
  const results = new Map([['total', {} as never], ['by_month', {} as never]]);
  const next: PlannedSpec = { ...base, blocks: [{ ...kpi, label: 'Yeni etiket' }, monthly2026, regions] };
  assertEquals(blocksToRun(next, previous, results).map((b) => b.id), ['by_month', 'by_region']);
  const spaced = { ...kpi, sql: `  ${kpi.sql.replaceAll(' ', '   ')} ;` };
  assertEquals(blocksToRun({ ...base, blocks: [spaced] }, previous, results).length, 0);
  assertEquals(blocksToRun({ ...base, blocks: [kpi] }, previous, new Map()).length, 1);
});

Deno.test('only the owner or a project admin may change a report', () => {
  assertCanChange('analyst', { ownerId: 'u1' }, 'u1');
  assertCanChange('project_admin', { ownerId: 'u1' }, 'u2');
  assertThrows(() => assertCanChange('analyst', { ownerId: 'u1' }, 'u2'), AppError, 'owner or a project admin');
});

Deno.test({ name: 'refine, refine_block, revert and clarification versions', ...opts }, async (t) => {
  const pool = getInternalPool(dbUrl!);
  const sql = postgres(dbUrl!, { max: 1, onnotice: () => {} });
  const [user] = await sql`select id from public.profiles where email = 'analyst@demo.local'`;
  const userId = user!.id as string;
  const context: AgentContext = await loadContext(pool, NEKO, 'analyst', '2026-12-09');
  const sourceId = context.sources[0]!.id;
  const executed: string[] = [];
  const base = sourceExecutor(dbUrl!, 100, 5_000);
  const created: string[] = [];
  const deps = (provider: MockProvider): JobDeps => ({
    pool,
    provider,
    rowCap: 100,
    modelTier: 'smart',
    audit: () => Promise.resolve(),
    execute: (source, query) => (executed.push(query), base(source, query)),
  });
  const spec = (blocks: ReportBlock[], extra: Partial<PlannedSpec> = {}): PlannedSpec => ({
    title: 'Satış',
    question: 'Satışlar nasıl?',
    dataSourceId: sourceId,
    assumptions: [],
    blocks,
    ...extra,
  });

  /** Mirrors the handler: next version + background job, awaited here. */
  async function change(
    reportId: string,
    provider: MockProvider,
    instruction: string,
    make: (current: ReportSpec, results: Awaited<ReturnType<typeof latestResults>>) => ReportJob['pipeline'],
    provisional?: ReportSpec,
  ) {
    const report = (await loadReport(pool, reportId))!;
    const current = (await loadVersionSpec(pool, reportId, report.currentVersion))!;
    const results = await latestResults(pool, reportId, report.currentVersion);
    const ids = await createVersionRecords(pool, {
      reportId,
      userId,
      instruction,
      provisional: provisional ?? current,
    });
    executed.length = 0;
    const outcome = await runReportJob(deps(provider), {
      ids,
      context,
      userId,
      action: 'refine',
      pipeline: make(current, results),
    });
    return { ids, outcome };
  }

  try {
    const provider = new MockProvider({
      responders: {
        'report.plan': () => spec([kpi, monthly]),
        'report.narrate': () => narration,
        'report.refine': () => ({
          spec: spec([kpi, monthly2026, regions], { title: 'Satış 2026' }),
          changeSummary: 'Sadece 2026 ve bölge tablosu',
        }),
        'report.refine_block': () => ({
          block: { ...monthly2026, chart: 'bar' as const, id: 'ignored_id' },
          changeSummary: 'Çubuk grafik',
        }),
      },
    });
    const ids = await createReportRecords(pool, {
      projectId: NEKO,
      ownerId: userId,
      question: 'Satışlar nasıl?',
      dataSourceId: sourceId,
    });
    created.push(ids.reportId);
    await runCreateJob(deps(provider), { ids, context, question: 'Satışlar nasıl?', userId });
    const v1Total = (await latestResults(pool, ids.reportId, 1)).get('total')!;

    await t.step('refine: version 2, unchanged KPI reused, changed and new blocks run', async () => {
      const { ids: v2, outcome } = await change(
        ids.reportId,
        provider,
        'Sadece 2026, bölge kırılımı ekle',
        (current, results) => (p) =>
          runRefinePipeline(p, context, current, results, 'Sadece 2026, bölge kırılımı ekle'),
      );
      assertEquals(v2.version, 2);
      assertEquals(outcome?.status, 'succeeded');
      assertEquals(executed.length, 2);
      assert(!executed.some((q) => q.includes('as total from order_lines')));
      assertEquals(outcome!.results.map((r) => r.blockId), ['total', 'by_month', 'by_region']);
      assertEquals(outcome!.results[0], v1Total);
      const [row] =
        await sql`select change_summary from public.report_versions where report_id = ${ids.reportId} and version = 2`;
      assertEquals(row!.change_summary, 'Sadece 2026 ve bölge tablosu');
      const [report] = await sql`select current_version, title from public.reports where id = ${ids.reportId}`;
      assertEquals(report, { current_version: 2, title: 'Satış 2026' });
    });

    await t.step('refine_block: only the target block runs and keeps its id', async () => {
      const { ids: v3, outcome } = await change(
        ids.reportId,
        provider,
        '[by_month] çubuk grafik yap',
        (current, results) => (p) =>
          runBlockRefinePipeline(p, context, current, results, 'by_month', 'çubuk grafik yap'),
      );
      assertEquals(v3.version, 3);
      assertEquals(executed.length, 1);
      const block = outcome!.spec.blocks.find((b) => b.id === 'by_month');
      assertEquals(block?.type === 'chart' && block.chart, 'bar');
      assertEquals(outcome!.spec.blocks.map((b) => b.id), ['total', 'by_month', 'by_region']);
    });

    await t.step('revert: version 4 copies v1, nothing re-runs, narrative reused', async () => {
      const v1 = (await loadVersionSpec(pool, ids.reportId, 1))!;
      const v1Results = await latestResults(pool, ids.reportId, 1);
      const before = provider.calls.length;
      const { ids: v4, outcome } = await change(
        ids.reportId,
        provider,
        'revert to v1',
        () => (p) => runRevertPipeline(p, context, v1, v1Results, 1),
        v1,
      );
      assertEquals(v4.version, 4);
      assertEquals(executed.length, 0);
      assertEquals(provider.calls.length, before); // no LLM call at all
      assertEquals(outcome!.spec.blocks, v1.blocks);
      assertEquals(outcome!.changeSummary, 'v1 sürümüne geri dönüldü');
      assertEquals(outcome!.spec.narrative, v1.narrative);
    });

    await t.step('answer_clarification: a clarification version becomes a full report', async () => {
      let planned = 0;
      const clarifying = new MockProvider({
        responders: {
          'report.plan': (request) => {
            planned += 1;
            return request.messages[0]!.text.includes('Son 3 ay')
              ? spec([kpi])
              : spec([], { clarification: { question: 'Hangi dönem?', options: ['Son 3 ay', 'Bu yıl'] } });
          },
          'report.narrate': () => narration,
        },
      });
      const c = await createReportRecords(pool, {
        projectId: NEKO,
        ownerId: userId,
        question: 'Performans nasıl?',
        dataSourceId: sourceId,
      });
      created.push(c.reportId);
      const first = await runCreateJob(deps(clarifying), { ids: c, context, question: 'Performans nasıl?', userId });
      assertEquals(first?.status, 'needs_clarification');
      const { ids: v2, outcome } = await change(
        c.reportId,
        clarifying,
        'Son 3 ay',
        (current) => (p) => runClarificationPipeline(p, context, current, 'Son 3 ay'),
      );
      assertEquals(v2.version, 2);
      assertEquals(planned, 2);
      assertEquals(outcome?.status, 'succeeded');
      assertEquals(outcome!.spec.question, 'Performans nasıl?');
      assertEquals(outcome!.changeSummary, 'Netleştirme: Son 3 ay');
    });
  } finally {
    if (created.length > 0) await sql`delete from public.reports where id in ${sql(created)}`;
    await sql.end();
    await closeInternalPool();
  }
});

Deno.test('mock refine output validates for a stored spec that has narration', () => {
  const stored: ReportSpec = {
    title: 't',
    question: 'q',
    dataSourceId: '00000000-0000-4000-8000-000000000001',
    assumptions: [],
    blocks: [kpi],
    narrative: 'n',
    suggestions: ['a', 'b'],
  };
  RefinedSpec.parse(mockRefine(stored));
});
