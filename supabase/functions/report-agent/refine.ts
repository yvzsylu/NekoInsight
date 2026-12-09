/** PROJECT.md §6.3: refine, refine a block, revert, answer a clarification. */
import { addUsage, type LlmUsage, ZERO_USAGE } from '../_shared/llm/index.ts';
import { type BlockResult, type PlannedSpec, RefinedBlock, RefinedSpec, type ReportSpec } from '../_shared/schemas.ts';
import type { AgentContext } from './context.ts';
import type { JobOutcome } from './create.ts';
import { executeBlocks, narrateReport, type PipelineDeps, runCreatePipeline } from './pipeline.ts';
import { REFINE_BLOCK_SYSTEM, REFINE_SYSTEM, refineBlockMessages, refineMessages } from './prompts.ts';

const normalize = (sql: string) => sql.replace(/;\s*$/, '').replace(/\s+/g, ' ').trim();

/** Blocks that must run: new ids, changed SQL, or no reusable result. */
export function blocksToRun(spec: PlannedSpec, previous: ReportSpec | undefined, results: Map<string, BlockResult>) {
  const before = new Map((previous?.blocks ?? []).map((b) => [b.id, b]));
  return spec.blocks.filter((block) => {
    const old = before.get(block.id);
    return !old || normalize(old.sql) !== normalize(block.sql) || !results.has(block.id);
  });
}

/**
 * Runs only the blocks that changed, reuses the other results, and narrates
 * again unless nothing ran and the block set is the same.
 */
export async function finishSpec(
  deps: PipelineDeps,
  context: AgentContext,
  spec: PlannedSpec,
  previous: ReportSpec | undefined,
  previousResults: Map<string, BlockResult>,
  changeSummary: string,
  usageSoFar: LlmUsage = ZERO_USAGE,
): Promise<JobOutcome> {
  let usage = usageSoFar;
  const toRun = blocksToRun(spec, previous, previousResults);
  const reused = spec.blocks.length - toRun.length;
  await deps.steps.start('execute');
  const executed = await executeBlocks(deps, context, spec, toRun);
  usage = addUsage(usage, executed.usage);
  const ran = new Map(executed.results.map((r) => [r.blockId, r]));
  const ranBlocks = new Map(executed.blocks.map((b) => [b.id, b]));
  const results = spec.blocks.map((b) => ran.get(b.id) ?? previousResults.get(b.id)!);
  const blocks = spec.blocks.map((b) => ranBlocks.get(b.id) ?? b);
  const failed = results.filter((r) => r.error).length;
  await deps.steps.finish(
    'execute',
    failed === results.length && results.length > 0 ? 'failed' : 'done',
    `${toRun.length} run, ${reused} reused`,
  );
  const repaired = executed.results.reduce((n, r) => n + r.repairs.length, 0);
  if (repaired > 0) {
    await deps.steps.start('repair');
    await deps.steps.finish('repair', 'done', `${repaired} repairs`);
  }

  const out: ReportSpec = { ...spec, blocks };
  if (results.length > 0 && failed === results.length) {
    return { status: 'failed', spec: out, results, usage, changeSummary, error: 'No query could be run' };
  }
  const sameBlocks = previous !== undefined && toRun.length === 0 &&
    previous.blocks.map((b) => b.id).join() === spec.blocks.map((b) => b.id).join();
  if (sameBlocks && previous.narrative) {
    out.narrative = previous.narrative;
    if (previous.suggestions) out.suggestions = previous.suggestions;
    await deps.steps.start('narrate');
    await deps.steps.finish('narrate', 'skipped', 'unchanged results');
  } else {
    await deps.steps.start('narrate');
    try {
      const narration = await narrateReport(deps, context, out, results);
      usage = addUsage(usage, narration.usage);
      out.narrative = narration.data.narrative;
      out.suggestions = narration.data.suggestions;
      await deps.steps.finish('narrate', 'done');
    } catch (error) {
      await deps.steps.finish('narrate', 'failed', error instanceof Error ? error.name : 'narration failed');
    }
  }
  return { status: 'succeeded', spec: out, results, usage, changeSummary };
}

/** Whole-report refinement with the smart model. */
export async function runRefinePipeline(
  deps: PipelineDeps,
  context: AgentContext,
  current: ReportSpec,
  previousResults: Map<string, BlockResult>,
  instruction: string,
): Promise<JobOutcome> {
  await deps.steps.start('understand');
  await deps.steps.finish('understand', 'done');
  await deps.steps.start('plan');
  const refined = await deps.provider.generateJson({
    name: 'report.refine',
    schema: RefinedSpec,
    system: REFINE_SYSTEM,
    messages: refineMessages(context, current, instruction),
    model: 'smart',
    fixtureKey: `${current.question}\n${instruction}`,
  });
  const spec: PlannedSpec = { ...refined.data.spec, question: current.question, dataSourceId: current.dataSourceId };
  if (spec.clarification || spec.blocks.length === 0) {
    await deps.steps.finish('plan', 'done', 'clarification');
    return {
      status: 'needs_clarification',
      spec,
      results: [],
      usage: refined.usage,
      changeSummary: refined.data.changeSummary,
    };
  }
  await deps.steps.finish('plan', 'done', refined.data.changeSummary);
  return await finishSpec(deps, context, spec, current, previousResults, refined.data.changeSummary, refined.usage);
}

/** Refines one block; every other block keeps its result. */
export async function runBlockRefinePipeline(
  deps: PipelineDeps,
  context: AgentContext,
  current: ReportSpec,
  previousResults: Map<string, BlockResult>,
  blockId: string,
  instruction: string,
): Promise<JobOutcome> {
  const target = current.blocks.find((b) => b.id === blockId);
  if (!target) throw new Error(`block ${blockId} not found`);
  await deps.steps.start('understand');
  await deps.steps.finish('understand', 'done');
  await deps.steps.start('plan');
  const refined = await deps.provider.generateJson({
    name: 'report.refine_block',
    schema: RefinedBlock,
    system: REFINE_BLOCK_SYSTEM,
    messages: refineBlockMessages(context, current, target, instruction),
    model: 'smart',
    fixtureKey: `${blockId}\n${instruction}`,
  });
  const block = { ...refined.data.block, id: blockId };
  await deps.steps.finish('plan', 'done', refined.data.changeSummary);
  const spec: PlannedSpec = { ...current, blocks: current.blocks.map((b) => (b.id === blockId ? block : b)) };
  // The changed block must run even if the model kept its SQL (e.g. a different chart needs other columns).
  const results = new Map(previousResults);
  results.delete(blockId);
  return await finishSpec(deps, context, spec, current, results, refined.data.changeSummary, refined.usage);
}

/** New version with an old spec; results of that version are reused when available. */
export async function runRevertPipeline(
  deps: PipelineDeps,
  context: AgentContext,
  target: ReportSpec,
  targetResults: Map<string, BlockResult>,
  fromVersion: number,
): Promise<JobOutcome> {
  await deps.steps.start('understand');
  await deps.steps.finish('understand', 'done', `v${fromVersion}`);
  return await finishSpec(deps, context, target, target, targetResults, `v${fromVersion} sürümüne geri dönüldü`);
}

/** Re-plans the original question with the user's answer to the clarification. */
export async function runClarificationPipeline(
  deps: PipelineDeps,
  context: AgentContext,
  current: ReportSpec,
  answer: string,
): Promise<JobOutcome> {
  const asked = current.clarification?.question ?? 'Netleştirme';
  const question = `${current.question}\n(${asked} → ${answer})`;
  const outcome = await runCreatePipeline(deps, context, question);
  return {
    ...outcome,
    spec: { ...outcome.spec, question: current.question },
    changeSummary: `Netleştirme: ${answer}`.slice(0, 160),
  };
}
