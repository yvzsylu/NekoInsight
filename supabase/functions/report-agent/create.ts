import type { AuditEvent } from '../_shared/audit.ts';
import type { Sql } from '../_shared/deps.ts';
import { executeExternal, executeInternal, loadVaultSecret, type QueryResult } from '../_shared/executor.ts';
import { LlmOutputError, type LlmProvider, LlmUnavailableError, type ModelTier } from '../_shared/llm/index.ts';
import type { AgentContext, SourceContext } from './context.ts';
import { type CreateOutcome, type PipelineDeps, runCreatePipeline } from './pipeline.ts';
import { StepTracker } from './steps.ts';
import { finishRun, type ReportIds, updateSteps } from './store.ts';

export interface JobDeps {
  pool: Sql;
  provider: LlmProvider;
  execute: (source: SourceContext, sql: string) => Promise<QueryResult>;
  audit: (event: AuditEvent) => Promise<void>;
  rowCap: number;
  /** Tier the smart-model calls ran on (`fast` once the day's smart budget is used up); audited. */
  modelTier: ModelTier;
}

export type ReportAction = 'create' | 'refine' | 'refine_block' | 'revert' | 'answer_clarification';

export interface JobOutcome extends CreateOutcome {
  changeSummary: string;
}

export interface ReportJob {
  ids: ReportIds;
  context: AgentContext;
  userId: string;
  action: ReportAction;
  pipeline: (deps: PipelineDeps) => Promise<JobOutcome>;
}

export interface CreateJob {
  ids: ReportIds;
  context: AgentContext;
  question: string;
  userId: string;
}

/** Executes guard-approved SQL for internal (reader role) or external (Vault URL) sources. */
export function sourceExecutor(dbUrl: string, rowCap: number, timeoutMs: number) {
  const urls = new Map<string, string>();
  return async (source: SourceContext, sql: string): Promise<QueryResult> => {
    const options = { sql, schema: source.schema, rowCap, timeoutMs };
    if (source.kind === 'upload') return await executeInternal(dbUrl, options);
    let url = urls.get(source.id);
    if (!url) {
      url = await loadVaultSecret(dbUrl, source.vaultSecretName ?? '');
      urls.set(source.id, url);
    }
    return await executeExternal(url, options);
  };
}

export function safeFailure(error: unknown): string {
  if (error instanceof LlmUnavailableError) return 'The AI service is busy, please try again';
  if (error instanceof LlmOutputError) return 'The AI returned an unusable answer, please try again';
  return 'Report generation failed';
}

async function auditQueries(deps: JobDeps, job: ReportJob, outcome: CreateOutcome): Promise<void> {
  for (const result of outcome.results) {
    await deps.audit({
      action: 'query.execute',
      actorId: job.userId,
      projectId: job.context.project.id,
      entity: 'report_run',
      entityId: job.ids.runId,
      details: {
        blockId: result.blockId,
        rows: result.rowCount,
        durationMs: result.durationMs,
        repairs: result.repairs.length,
        ok: !result.error,
      },
    });
  }
}

/** Background part of every report action: pipeline, persistence and audit. Never throws. */
export async function runReportJob(deps: JobDeps, job: ReportJob): Promise<JobOutcome | undefined> {
  const started = performance.now();
  const steps = new StepTracker((s) => updateSteps(deps.pool, job.ids.runId, s));
  try {
    const outcome = await job.pipeline({ provider: deps.provider, execute: deps.execute, steps, rowCap: deps.rowCap });
    await steps.start('save');
    await steps.finish('save', 'done');
    await finishRun(deps.pool, {
      ids: job.ids,
      status: outcome.status,
      spec: outcome.spec,
      changeSummary: outcome.changeSummary,
      results: outcome.results,
      steps: steps.steps,
      durationMs: Math.round(performance.now() - started),
      tokens: outcome.usage.totalTokens,
      error: outcome.error ?? null,
    });
    await deps.audit({
      action: `report.${job.action}`,
      actorId: job.userId,
      projectId: job.context.project.id,
      entity: 'report',
      entityId: job.ids.reportId,
      details: {
        runId: job.ids.runId,
        version: job.ids.version,
        status: outcome.status,
        blocks: outcome.results.length,
        tokens: outcome.usage.totalTokens,
        model: deps.modelTier,
      },
    });
    await auditQueries(deps, job, outcome);
    return outcome;
  } catch (error) {
    console.error(
      JSON.stringify({
        level: 'error',
        event: 'report_job_failed',
        action: job.action,
        runId: job.ids.runId,
        error: String(error),
      }),
    );
    for (const step of steps.steps.filter((s) => s.status === 'running')) await steps.finish(step.key, 'failed');
    try {
      await finishRun(deps.pool, {
        ids: job.ids,
        status: 'failed',
        spec: null,
        changeSummary: null,
        results: [],
        steps: steps.steps,
        durationMs: Math.round(performance.now() - started),
        tokens: 0,
        error: safeFailure(error),
      });
      await deps.audit({
        action: 'report.failed',
        actorId: job.userId,
        projectId: job.context.project.id,
        entity: 'report',
        entityId: job.ids.reportId,
        details: { runId: job.ids.runId, action: job.action, reason: error instanceof Error ? error.name : 'unknown' },
      });
    } catch (persistError) {
      console.error(
        JSON.stringify({ level: 'error', event: 'report_fail_persist_failed', error: String(persistError) }),
      );
    }
    return undefined;
  }
}

/** `create`: plan a new report from a question. */
export function runCreateJob(deps: JobDeps, job: CreateJob): Promise<JobOutcome | undefined> {
  return runReportJob(deps, {
    ids: job.ids,
    context: job.context,
    userId: job.userId,
    action: 'create',
    pipeline: async (p) => ({ ...(await runCreatePipeline(p, job.context, job.question)), changeSummary: 'İlk sürüm' }),
  });
}
