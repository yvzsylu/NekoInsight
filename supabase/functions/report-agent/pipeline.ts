/** The report pipeline (PROJECT.md §6.2 steps 3–7), independent of HTTP and storage. */
import { QueryError, type QueryResult, runAll } from '../_shared/executor.ts';
import { addUsage, type LlmProvider, type LlmUsage, ZERO_USAGE } from '../_shared/llm/index.ts';
import {
  type BlockResult,
  Narration,
  PlannedSpec,
  RepairedSql,
  type ReportBlock,
  type ReportSpec,
} from '../_shared/schemas.ts';
import { guardSql } from '../_shared/sql-guard.ts';
import { type AgentContext, guardContextFor, type SourceContext } from './context.ts';
import {
  NARRATE_SYSTEM,
  narrateMessages,
  PLAN_SYSTEM,
  planMessages,
  REPAIR_SYSTEM,
  repairMessages,
} from './prompts.ts';
import type { StepTracker } from './steps.ts';

export const MAX_REPAIRS = 2;

export interface PipelineDeps {
  provider: LlmProvider;
  /** Executes guard-approved SQL against the source. */
  execute: (source: SourceContext, sql: string) => Promise<QueryResult>;
  steps: StepTracker;
  rowCap: number;
  /** Repair attempts per block (default MAX_REPAIRS); reruns of saved versions use 0. */
  maxRepairs?: number;
}

export interface ExecutionOutcome {
  results: BlockResult[];
  usage: LlmUsage;
}

export interface CreateOutcome {
  status: 'succeeded' | 'needs_clarification' | 'failed';
  spec: ReportSpec;
  results: BlockResult[];
  usage: LlmUsage;
  error?: string;
}

export function sourceFor(context: AgentContext, dataSourceId: string): SourceContext {
  return context.sources.find((s) => s.id === dataSourceId) ?? context.sources[0]!;
}

/** Plans a report spec (or a clarification) with the smart model. */
export async function planReport(deps: PipelineDeps, context: AgentContext, question: string) {
  const result = await deps.provider.generateJson({
    name: 'report.plan',
    schema: PlannedSpec,
    system: PLAN_SYSTEM,
    messages: planMessages(context, question),
    model: 'smart',
    fixtureKey: question,
  });
  const spec = { ...result.data, question };
  // The model must pick one of the project's sources; fall back to the first.
  spec.dataSourceId = sourceFor(context, spec.dataSourceId).id;
  return { spec, usage: result.usage };
}

/** Column names a block needs in its result. */
export function requiredColumns(block: ReportBlock): string[] {
  if (block.type === 'kpi') return [block.valueColumn, ...(block.compareColumn ? [block.compareColumn] : [])];
  if (block.type === 'chart') return [block.x, ...block.y, ...(block.series ? [block.series] : [])];
  return block.columns ?? [];
}

function shapeError(block: ReportBlock, result: QueryResult): string | undefined {
  const names = new Set(result.columns.map((c) => c.name));
  const missing = requiredColumns(block).filter((name) => !names.has(name));
  if (missing.length > 0) {
    return `result columns are [${[...names].join(', ')}] but the block needs ${missing.join(', ')}`;
  }
  if (block.type === 'kpi' && result.rowCount !== 1) return `a kpi must return exactly one row, got ${result.rowCount}`;
  return undefined;
}

function errorText(error: unknown): string {
  if (error instanceof QueryError) return error.message;
  return 'query failed';
}

/** Guards, executes and (up to MAX_REPAIRS times) repairs one block. */
async function runBlock(
  deps: PipelineDeps,
  context: AgentContext,
  source: SourceContext,
  block: ReportBlock,
): Promise<{ block: ReportBlock; result: BlockResult; usage: LlmUsage }> {
  const guardContext = guardContextFor(context, source, deps.rowCap);
  const repairs: BlockResult['repairs'] = [];
  let usage = ZERO_USAGE;
  let sql = block.sql;
  for (let attempt = 0;; attempt += 1) {
    const started = performance.now();
    let problem: string;
    const guarded = await guardSql(sql, guardContext);
    if (!guarded.ok) {
      problem = `rejected by the SQL guard (${guarded.rule}): ${guarded.message}`;
    } else {
      try {
        const result = await deps.execute(source, guarded.sql);
        const shape = shapeError(block, result);
        if (!shape) {
          return {
            block: { ...block, sql: guarded.statement },
            usage,
            result: {
              blockId: block.id,
              sql: guarded.statement,
              columns: result.columns,
              rows: result.rows,
              rowCount: result.rowCount,
              truncated: result.truncated,
              durationMs: result.durationMs,
              repairs,
            },
          };
        }
        problem = shape;
      } catch (error) {
        // Only database answers are worth a repair; infrastructure errors fail the block.
        if (!(error instanceof QueryError)) throw error;
        problem = errorText(error);
      }
    }
    if (attempt >= (deps.maxRepairs ?? MAX_REPAIRS)) {
      return {
        block: { ...block, sql },
        usage,
        result: {
          blockId: block.id,
          sql,
          columns: [],
          rows: [],
          rowCount: 0,
          truncated: false,
          durationMs: Math.round(performance.now() - started),
          repairs,
          error: problem.slice(0, 500),
        },
      };
    }
    const repaired = await deps.provider.generateJson({
      name: 'report.repair',
      schema: RepairedSql,
      system: REPAIR_SYSTEM,
      messages: repairMessages(context, block, sql, problem),
      // Repairs are small and frequent: the fast model keeps the smart model's daily quota for planning.
      model: 'fast',
      thinking: 'low',
      fixtureKey: `${block.id}:${attempt}:${sql}`,
    });
    usage = addUsage(usage, repaired.usage);
    repairs.push({ error: problem.slice(0, 500), sql: repaired.data.sql });
    sql = repaired.data.sql;
  }
}

/** Runs blocks in parallel; returns the spec with the SQL that actually ran. */
export async function executeBlocks(
  deps: PipelineDeps,
  context: AgentContext,
  spec: PlannedSpec,
  blocks: ReportBlock[] = spec.blocks,
): Promise<{ blocks: ReportBlock[]; results: BlockResult[]; usage: LlmUsage }> {
  const source = sourceFor(context, spec.dataSourceId);
  const settled = await runAll(blocks, (block) => runBlock(deps, context, source, block), 3);
  let usage = ZERO_USAGE;
  const out = settled.map((entry, i) => {
    if (entry.ok) {
      usage = addUsage(usage, entry.value.usage);
      return entry.value;
    }
    const block = blocks[i]!;
    // Infrastructure or LLM failure for this block: keep it as failed instead of failing the run.
    return {
      block,
      result: {
        blockId: block.id,
        sql: block.sql,
        columns: [],
        rows: [],
        rowCount: 0,
        truncated: false,
        durationMs: 0,
        repairs: [],
        error: 'block could not be run',
      } satisfies BlockResult,
    };
  });
  return { blocks: out.map((o) => o.block), results: out.map((o) => o.result), usage };
}

/** Narrative and suggestions with the fast model; failures leave the report without narrative. */
export async function narrateReport(
  deps: PipelineDeps,
  context: AgentContext,
  spec: PlannedSpec,
  results: BlockResult[],
) {
  const narration = await deps.provider.generateJson({
    name: 'report.narrate',
    schema: Narration,
    system: NARRATE_SYSTEM,
    messages: narrateMessages(spec, results, context.project.access),
    model: 'fast',
    thinking: 'low',
    fixtureKey: spec.question,
  });
  return narration;
}

/** Plan → guard/execute/repair → narrate, updating the step timeline as it goes. */
export async function runCreatePipeline(
  deps: PipelineDeps,
  context: AgentContext,
  question: string,
): Promise<CreateOutcome> {
  const { steps } = deps;
  await steps.start('understand');
  await steps.finish('understand', 'done');

  await steps.start('plan');
  const planned = await planReport(deps, context, question);
  let usage = planned.usage;
  if (planned.spec.clarification || planned.spec.blocks.length === 0) {
    await steps.finish('plan', 'done', 'clarification');
    return { status: 'needs_clarification', spec: planned.spec, results: [], usage };
  }
  await steps.finish('plan', 'done', `${planned.spec.blocks.length} blocks`);

  await steps.start('execute');
  const executed = await executeBlocks(deps, context, planned.spec);
  usage = addUsage(usage, executed.usage);
  const failed = executed.results.filter((r) => r.error).length;
  const repaired = executed.results.reduce((n, r) => n + r.repairs.length, 0);
  const slowest = executed.results.reduce((ms, r) => Math.max(ms, r.durationMs), 0);
  const took = slowest < 1_000 ? `${slowest} ms` : `${(slowest / 1_000).toFixed(1)} s`;
  await steps.finish(
    'execute',
    failed === executed.results.length ? 'failed' : 'done',
    `${executed.results.length - failed}/${executed.results.length} queries, ${took}`,
  );
  if (repaired > 0) {
    await steps.start('repair');
    await steps.finish('repair', 'done', `${repaired} repairs`);
  }
  const spec: ReportSpec = { ...planned.spec, blocks: executed.blocks };
  if (failed === executed.results.length) {
    return { status: 'failed', spec, results: executed.results, usage, error: 'No query could be run' };
  }

  await steps.start('narrate');
  try {
    const narration = await narrateReport(deps, context, spec, executed.results);
    usage = addUsage(usage, narration.usage);
    spec.narrative = narration.data.narrative;
    spec.suggestions = narration.data.suggestions;
    await steps.finish('narrate', 'done');
  } catch (error) {
    await steps.finish('narrate', 'failed', error instanceof Error ? error.name : 'narration failed');
  }
  return { status: 'succeeded', spec, results: executed.results, usage };
}
