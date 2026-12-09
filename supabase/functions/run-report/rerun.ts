/** Reruns a saved report version with fresh data (PROJECT.md §6.4). No planning, no repair. */
import { addUsage, type LlmUsage, ZERO_USAGE } from '../_shared/llm/index.ts';
import type { BlockResult, ReportSpec } from '../_shared/schemas.ts';
import type { AgentContext } from '../report-agent/context.ts';
import { executeBlocks, narrateReport, type PipelineDeps } from '../report-agent/pipeline.ts';

export interface RerunOutcome {
  status: 'succeeded' | 'failed';
  results: BlockResult[];
  narrative?: string;
  suggestions?: string[];
  usage: LlmUsage;
  error?: string;
}

/** A version can be rerun when it has blocks and is not waiting for a clarification. */
export function isRunnable(spec: ReportSpec): boolean {
  return spec.blocks.length > 0 && !spec.clarification;
}

export async function rerunVersion(
  deps: PipelineDeps,
  context: AgentContext,
  spec: ReportSpec,
  narrate: boolean,
): Promise<RerunOutcome> {
  await deps.steps.start('execute');
  if (!context.sources.some((s) => s.id === spec.dataSourceId)) {
    // The source was removed or is no longer approved for this user's role.
    await deps.steps.finish('execute', 'failed', 'data source unavailable');
    return {
      status: 'failed',
      results: [],
      usage: ZERO_USAGE,
      error: 'The data source of this report is not available',
    };
  }
  const executed = await executeBlocks({ ...deps, maxRepairs: 0 }, context, spec);
  const failed = executed.results.filter((r) => r.error).length;
  const allFailed = failed === executed.results.length;
  await deps.steps.finish(
    'execute',
    allFailed ? 'failed' : 'done',
    `${executed.results.length - failed}/${executed.results.length} queries`,
  );
  if (allFailed) {
    return { status: 'failed', results: executed.results, usage: ZERO_USAGE, error: 'No query could be run' };
  }
  let usage = executed.usage;
  const outcome: RerunOutcome = { status: 'succeeded', results: executed.results, usage };
  await deps.steps.start('narrate');
  if (!narrate) {
    await deps.steps.finish('narrate', 'skipped', 'not requested');
    return outcome;
  }
  try {
    const narration = await narrateReport(deps, context, spec, executed.results);
    usage = addUsage(usage, narration.usage);
    await deps.steps.finish('narrate', 'done');
    return { ...outcome, usage, narrative: narration.data.narrative, suggestions: narration.data.suggestions };
  } catch (error) {
    await deps.steps.finish('narrate', 'failed', error instanceof Error ? error.name : 'narration failed');
    return outcome;
  }
}
