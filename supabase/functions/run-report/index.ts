import { logEvent } from '../_shared/audit.ts';
import { handle } from '../_shared/auth.ts';
import { AppError, jsonResponse } from '../_shared/errors.ts';
import { getInternalPool } from '../_shared/executor.ts';
import { createProvider, ZERO_USAGE } from '../_shared/llm/index.ts';
import { requireProjectRole } from '../_shared/permissions.ts';
import { admitAiRequest } from '../_shared/rateLimit.ts';
import { assertCanReadReport } from '../_shared/reports.ts';
import { readJson } from '../_shared/request.ts';
import { RunReportRequest } from '../_shared/schemas.ts';
import { loadContext, todayIstanbul } from '../report-agent/context.ts';
import { safeFailure, sourceExecutor } from '../report-agent/create.ts';
import { mockNarration } from '../report-agent/mock.ts';
import { StepTracker } from '../report-agent/steps.ts';
import { loadReport, loadVersionSpec, updateSteps } from '../report-agent/store.ts';
import { isRunnable, rerunVersion } from './rerun.ts';
import { publicBlocks, resolveActor } from './actor.ts';
import { createRun, finishRerun, loadSchedule } from './store.ts';

Deno.serve(handle(['user', 'secret'], async ({ req, caller, admin, env }) => {
  const deadlineAt = Date.now() + env.JOB_DEADLINE_MS;
  const body = await readJson(req, RunReportRequest);
  const pool = getInternalPool(env.SUPABASE_DB_URL);
  const schedule = body.scheduleId ? await loadSchedule(pool, body.scheduleId) : undefined;
  const actor = resolveActor(caller, body, schedule);

  const report = await loadReport(pool, body.reportId);
  if (!report) throw new AppError('not_found', 'Report not found');
  // Scheduled runs act with the owner's current permissions; a schedule needs analyst+ (as in RLS).
  const role = await requireProjectRole(
    admin,
    actor.userId,
    report.projectId,
    actor.trigger === 'schedule' ? 'analyst' : 'viewer',
  );
  assertCanReadReport(role, report, actor.userId);
  if (body.narrate) {
    // Narration uses only the fast model, so it does not touch the smart budget.
    await admitAiRequest(admin, actor.userId, report.projectId, { perMinute: env.AI_RATE_LIMIT_PER_MINUTE });
  }

  const version = body.version ?? report.currentVersion;
  const spec = await loadVersionSpec(pool, report.id, version);
  if (!spec) throw new AppError('not_found', 'Version not found');
  if (!isRunnable(spec)) throw new AppError('bad_request', 'This version has no blocks to run');

  const context = await loadContext(pool, report.projectId, role, todayIstanbul());
  const runId = await createRun(pool, { reportId: report.id, version, trigger: actor.trigger, userId: actor.userId });
  const steps = new StepTracker((s) => updateSteps(pool, runId, s));
  const started = performance.now();
  const provider = createProvider(env, { responders: { 'report.narrate': () => mockNarration() } }, { deadlineAt });
  const audit = (action: string, details: Record<string, unknown>) =>
    logEvent(admin, {
      action,
      actorId: actor.userId,
      projectId: report.projectId,
      entity: 'report_run',
      entityId: runId,
      details,
    });

  try {
    const outcome = await rerunVersion(
      {
        provider,
        steps,
        rowCap: env.QUERY_ROW_CAP,
        execute: sourceExecutor(env.SUPABASE_DB_URL, env.QUERY_ROW_CAP, env.QUERY_TIMEOUT_MS),
      },
      context,
      spec,
      body.narrate,
    );
    await steps.start('save');
    await steps.finish('save', 'done');
    await finishRerun(pool, runId, outcome, steps.steps, Math.round(performance.now() - started));
    await audit('report.run', {
      reportId: report.id,
      version,
      trigger: actor.trigger,
      scheduleId: actor.scheduleId,
      status: outcome.status,
      blocks: outcome.results.length,
    });
    for (const r of outcome.results) {
      await audit('query.execute', { blockId: r.blockId, rows: r.rowCount, durationMs: r.durationMs, ok: !r.error });
    }
    return jsonResponse({
      runId,
      reportId: report.id,
      version,
      status: outcome.status,
      title: spec.title,
      narrative: outcome.narrative ?? null,
      suggestions: outcome.suggestions ?? [],
      error: outcome.error ?? null,
      blocks: publicBlocks(spec, outcome.results),
    });
  } catch (error) {
    console.error(JSON.stringify({ level: 'error', event: 'report_run_failed', runId, error: String(error) }));
    const failure = { status: 'failed' as const, results: [], usage: ZERO_USAGE, error: safeFailure(error) };
    await finishRerun(pool, runId, failure, steps.steps, Math.round(performance.now() - started));
    await audit('report.run', { reportId: report.id, version, trigger: actor.trigger, status: 'failed' });
    throw error;
  }
}));
