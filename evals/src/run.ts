/**
 * NL→SQL eval runner: plans each golden question with the report-agent pipeline,
 * executes generated and expected SQL through the SQL guard and the read-only
 * executor, compares result sets and writes report.md + results.json.
 *
 *   deno task eval                 # Gemini (GEMINI_* env), writes evals/report.md
 *   deno task eval:mock            # MockProvider fixtures from the golden SQL, writes .tmp/
 *   flags: --project np|ff  --limit N  --concurrency N  --out DIR
 */
import { parseArgs } from '@std/cli/parse-args';
import { closeInternalPool, getInternalPool, runAll } from '../../supabase/functions/_shared/executor.ts';
import {
  createProvider,
  fixtureKeyOf,
  type LlmProvider,
  type LlmRequest,
  MockProvider,
} from '../../supabase/functions/_shared/llm/index.ts';
import { guardSql } from '../../supabase/functions/_shared/sql-guard.ts';
import type { z } from '../../supabase/functions/_shared/deps.ts';
import { type AgentContext, guardContextFor, loadContext } from '../../supabase/functions/report-agent/context.ts';
import { sourceExecutor } from '../../supabase/functions/report-agent/create.ts';
import { executeBlocks, type PipelineDeps, planReport } from '../../supabase/functions/report-agent/pipeline.ts';
import { StepTracker } from '../../supabase/functions/report-agent/steps.ts';
import { combineSingleRows, compareResults, type ResultSet } from './compare.ts';
import { type GoldenQuestion, type GoldenSet, loadGolden } from './golden.ts';
import { type BlockOutcome, type QuestionOutcome, renderReport } from './report.ts';

const ROW_CAP = 1000;
const TIMEOUT_MS = 15_000;

const args = parseArgs(Deno.args, {
  boolean: ['mock'],
  string: ['project', 'limit', 'concurrency', 'out'],
});
const mock = args.mock;
const outDir = new URL(`${args.out ?? '.'}/`, new URL('../', import.meta.url));
const dbUrl = Deno.env.get('SUPABASE_DB_URL');
if (!dbUrl) throw new Error('SUPABASE_DB_URL is not set (run through scripts/with-local-env.sh)');

/** Records which model answered each call (the smart tier may fall back to the fast one). */
class RecordingProvider implements LlmProvider {
  models: string[] = [];
  constructor(private readonly inner: LlmProvider) {}
  async generateJson<T extends z.ZodType>(request: LlmRequest<T>) {
    const result = await this.inner.generateJson(request);
    this.models.push(result.model);
    return result;
  }
}

interface Prepared {
  set: GoldenSet;
  context: AgentContext;
  expected: Map<string, ResultSet>;
}

async function expectedResult(
  context: AgentContext,
  q: GoldenQuestion,
  execute: ReturnType<typeof sourceExecutor>,
): Promise<ResultSet> {
  const source = context.sources[0]!;
  const guarded = await guardSql(q.sql, guardContextFor(context, source, ROW_CAP));
  if (!guarded.ok) throw new Error(`${q.id}: expected SQL rejected by the guard (${guarded.rule}): ${guarded.message}`);
  const result = await execute(source, guarded.sql);
  return { columns: result.columns.map((c) => c.name), rows: result.rows, truncated: result.truncated };
}

/** Mock plans: one table block with the expected SQL per question. */
async function mockFixtures(prepared: Prepared[]): Promise<Record<string, unknown>> {
  const fixtures: Record<string, unknown> = {};
  for (const { set, context, expected } of prepared) {
    for (const q of set.questions) {
      const key = await fixtureKeyOf({ name: 'report.plan', system: '', messages: [], fixtureKey: q.question });
      fixtures[key] = {
        title: q.question.slice(0, 120),
        question: q.question,
        dataSourceId: context.sources[0]!.id,
        assumptions: [],
        blocks: [{ id: 'answer', type: 'table', title: 'Yanıt', columns: expected.get(q.id)!.columns, sql: q.sql }],
      };
    }
  }
  return fixtures;
}

const isUnavailable = (o: QuestionOutcome) => o.reason.startsWith('pipeline error: LlmUnavailableError');

/** The eval measures answers, not API availability: one retry after a pause when the model was unavailable. */
async function runWithRetry(...args: Parameters<typeof runQuestion>): Promise<QuestionOutcome & { retried: boolean }> {
  const first = await runQuestion(...args);
  if (!isUnavailable(first)) return { ...first, retried: false };
  await new Promise((r) => setTimeout(r, 20_000));
  return { ...(await runQuestion(...args)), retried: true };
}

async function runQuestion(
  provider: LlmProvider,
  prepared: Prepared,
  q: GoldenQuestion,
  execute: ReturnType<typeof sourceExecutor>,
): Promise<QuestionOutcome> {
  const recorder = new RecordingProvider(provider);
  const deps: PipelineDeps = {
    provider: recorder,
    execute,
    steps: new StepTracker(() => Promise.resolve()),
    rowCap: ROW_CAP,
  };
  const expected = prepared.expected.get(q.id)!;
  const base = {
    id: q.id,
    project: prepared.set.project,
    difficulty: q.difficulty,
    question: q.question,
    expectedSql: q.sql,
    expectedRows: expected.rows.slice(0, 5),
    expectedRowCount: expected.rows.length,
  };
  const started = performance.now();
  let planMs = 0;
  try {
    const plan = await planReport(deps, prepared.context, q.question);
    planMs = Math.round(performance.now() - started);
    if (plan.spec.clarification || plan.spec.blocks.length === 0) {
      return {
        ...base,
        pass: false,
        reason: `asked a clarification: ${plan.spec.clarification?.question ?? 'no blocks'}`,
        blocks: [],
        planMs,
        totalMs: planMs,
        tokens: plan.usage.totalTokens,
        models: recorder.models,
      };
    }
    const executed = await executeBlocks(deps, prepared.context, plan.spec);
    const blocks: BlockOutcome[] = executed.results.map((r, i) => {
      const block = executed.blocks[i]!;
      const comparison = r.error ? undefined : compareResults(expected, {
        columns: r.columns.map((c) => c.name),
        rows: r.rows,
        truncated: r.truncated,
      }, { ordered: q.ordered ?? false, ...(q.compareColumns ? { compareColumns: q.compareColumns } : {}) });
      return {
        id: block.id,
        type: block.type,
        sql: r.sql,
        rowCount: r.rowCount,
        repairs: r.repairs.length,
        rows: r.rows.slice(0, 5),
        ...(r.error ? { error: r.error } : {}),
        ...(comparison ? { reason: comparison.match ? 'match' : comparison.reason } : {}),
      };
    });
    let matched = blocks.find((b) => b.reason === 'match');
    if (!matched && expected.rows.length === 1) {
      const combined = combineSingleRows(
        executed.results.filter((r) => !r.error).map((r) => ({
          id: r.blockId,
          set: { columns: r.columns.map((c) => c.name), rows: r.rows, truncated: r.truncated },
        })),
      );
      const comparison = combined &&
        compareResults(expected, combined, q.compareColumns ? { compareColumns: q.compareColumns } : {});
      if (comparison?.match) {
        matched = {
          id: 'kpi blocks combined',
          type: 'kpi',
          sql: '',
          rowCount: 1,
          repairs: 0,
          rows: combined!.rows,
          reason: 'match',
        };
      }
    }
    const reason = matched
      ? 'match'
      : blocks.map((b) => `${b.id}: ${b.error ? `error ${b.error.slice(0, 80)}` : b.reason}`).join('; ');
    return {
      ...base,
      pass: Boolean(matched),
      reason,
      ...(matched ? { matchedBlock: matched.id } : {}),
      blocks,
      planMs,
      totalMs: Math.round(performance.now() - started),
      tokens: plan.usage.totalTokens + executed.usage.totalTokens,
      models: recorder.models,
    };
  } catch (error) {
    return {
      ...base,
      pass: false,
      reason: `pipeline error: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`.slice(
        0,
        300,
      ),
      blocks: [],
      planMs: planMs || Math.round(performance.now() - started),
      totalMs: Math.round(performance.now() - started),
      tokens: 0,
      models: recorder.models,
    };
  }
}

async function main(): Promise<void> {
  const startedAt = new Date().toISOString();
  const t0 = performance.now();
  const pool = getInternalPool(dbUrl!);
  const execute = sourceExecutor(dbUrl!, ROW_CAP, TIMEOUT_MS);
  try {
    const files = ['neko_parts', 'fresh_foods'].map((name) => new URL(`../golden/${name}.json`, import.meta.url));
    const prepared: Prepared[] = [];
    for (const file of files) {
      const set = await loadGolden(file);
      if (args.project && !set.questions[0]!.id.startsWith(args.project)) continue;
      const context = await loadContext(pool, set.projectId, 'analyst', set.today);
      if (context.sources.length === 0) throw new Error(`${set.project}: no approved data source (run make seed)`);
      const expected = new Map<string, ResultSet>();
      for (const q of set.questions) expected.set(q.id, await expectedResult(context, q, execute));
      prepared.push({ set, context, expected });
    }

    const provider: LlmProvider = mock ? new MockProvider({ fixtures: await mockFixtures(prepared) }) : createProvider({
      LLM_PROVIDER: 'gemini',
      GEMINI_API_KEY: Deno.env.get('GEMINI_API_KEY'),
      GEMINI_MODEL_SMART: Deno.env.get('GEMINI_MODEL_SMART'),
      GEMINI_MODEL_FAST: Deno.env.get('GEMINI_MODEL_FAST'),
      LLM_TIMEOUT_MS: Number(Deno.env.get('LLM_TIMEOUT_MS') ?? 120_000),
    });

    const limit = args.limit ? Number(args.limit) : Infinity;
    const work = prepared.flatMap((p) => p.set.questions.slice(0, limit).map((q) => ({ p, q })));
    const concurrency = Number(args.concurrency ?? (mock ? 4 : 2));
    let done = 0;
    const settled = await runAll(work, async ({ p, q }) => {
      const outcome = await runWithRetry(provider, p, q, execute);
      done += 1;
      console.log(
        `[${done}/${work.length}] ${q.id} ${outcome.pass ? 'pass' : 'FAIL'} ${(outcome.totalMs / 1000).toFixed(1)}s ${
          outcome.pass ? '' : outcome.reason.slice(0, 120)
        }`,
      );
      return outcome;
    }, concurrency);
    const outcomes = settled.map((s) => {
      if (!s.ok) throw s.error;
      return s.value;
    });

    const info = { startedAt, provider: mock ? 'mock' : 'gemini', durationMs: Math.round(performance.now() - t0) };
    await Deno.mkdir(outDir, { recursive: true });
    await Deno.writeTextFile(new URL('report.md', outDir), renderReport(info, outcomes));
    await Deno.writeTextFile(new URL('results.json', outDir), JSON.stringify({ ...info, outcomes }, null, 2) + '\n');
    const passed = outcomes.filter((o) => o.pass).length;
    console.log(
      `accuracy ${passed}/${outcomes.length} (${((100 * passed) / outcomes.length).toFixed(1)}%) → ${
        new URL('report.md', outDir).pathname
      }`,
    );
  } finally {
    await closeInternalPool();
  }
}

await main();
