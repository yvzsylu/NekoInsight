import { logEvent } from '../_shared/audit.ts';
import { handle, requireUser } from '../_shared/auth.ts';
import { runInBackground } from '../_shared/background.ts';
import { AppError, jsonResponse } from '../_shared/errors.ts';
import { getInternalPool } from '../_shared/executor.ts';
import { createProvider } from '../_shared/llm/index.ts';
import { requireProjectRole } from '../_shared/permissions.ts';
import { admitAiRequest } from '../_shared/rateLimit.ts';
import { readJson } from '../_shared/request.ts';
import { ReportAgentRequest, type ReportSpec } from '../_shared/schemas.ts';
import { assertCanChange } from './access.ts';
import { loadContext, todayIstanbul } from './context.ts';
import { type JobDeps, type ReportJob, runCreateJob, runReportJob, sourceExecutor } from './create.ts';
import { mockNarration, mockPlan, mockRefine, mockRefineBlock } from './mock.ts';
import { runBlockRefinePipeline, runClarificationPipeline, runRefinePipeline, runRevertPipeline } from './refine.ts';
import {
  createReportRecords,
  createVersionRecords,
  latestResults,
  loadReport,
  loadVersionSpec,
  type ReportIds,
} from './store.ts';

Deno.serve(handle(['user'], async ({ req, caller, admin, env }) => {
  // The whole job, including the background part, must end before the runtime's wall clock.
  const deadlineAt = Date.now() + env.JOB_DEADLINE_MS;
  const userId = requireUser(caller);
  const body = await readJson(req, ReportAgentRequest);
  const pool = getInternalPool(env.SUPABASE_DB_URL);

  // Who may act, on which project.
  let projectId: string;
  let report: Awaited<ReturnType<typeof loadReport>>;
  if (body.action === 'create') {
    projectId = body.projectId;
  } else {
    report = await loadReport(pool, body.reportId);
    if (!report) throw new AppError('not_found', 'Report not found');
    projectId = report.projectId;
  }
  const role = await requireProjectRole(admin, userId, projectId, 'analyst');
  if (report) assertCanChange(role, report, userId);
  // Revert makes no AI call. The others use the smart model while today's shared budget lasts.
  const tier = body.action === 'revert' ? 'smart' : await admitAiRequest(admin, userId, projectId, {
    perMinute: env.AI_RATE_LIMIT_PER_MINUTE,
    smartDailyBudget: env.AI_SMART_DAILY_BUDGET,
  });

  const context = await loadContext(pool, projectId, role, todayIstanbul());
  const firstSource = context.sources[0];
  if (!firstSource) throw new AppError('bad_request', 'This project has no approved data yet');

  const current = report ? await loadVersionSpec(pool, report.id, report.currentVersion) : undefined;
  const provider = createProvider(env, {
    responders: {
      'report.plan': () => mockPlan(context, body.action === 'create' ? body.question : current!.question),
      'report.narrate': () => mockNarration(),
      'report.refine': () => mockRefine(current!),
      'report.refine_block': () => mockRefineBlock(current!, body.action === 'refine_block' ? body.blockId : ''),
    },
  }, { tier, deadlineAt });
  const deps: JobDeps = {
    pool,
    provider,
    execute: sourceExecutor(env.SUPABASE_DB_URL, env.QUERY_ROW_CAP, env.QUERY_TIMEOUT_MS),
    audit: (event) => logEvent(admin, event),
    rowCap: env.QUERY_ROW_CAP,
    modelTier: tier,
  };

  if (body.action === 'create') {
    const ids = await createReportRecords(pool, {
      projectId,
      ownerId: userId,
      question: body.question,
      dataSourceId: firstSource.id,
    });
    runInBackground(runCreateJob(deps, { ids, context, question: body.question, userId }));
    return jsonResponse(ids, 202);
  }

  if (!report || !current) throw new AppError('not_found', 'Report version not found');
  const previousResults = await latestResults(pool, report.id, report.currentVersion);
  let instruction: string;
  let provisional: ReportSpec = current;
  let pipeline: ReportJob['pipeline'];

  switch (body.action) {
    case 'refine':
      instruction = body.instruction;
      pipeline = (p) => runRefinePipeline(p, context, current, previousResults, body.instruction);
      break;
    case 'refine_block':
      if (!current.blocks.some((b) => b.id === body.blockId)) throw new AppError('not_found', 'Block not found');
      instruction = `[${body.blockId}] ${body.instruction}`;
      pipeline = (p) => runBlockRefinePipeline(p, context, current, previousResults, body.blockId, body.instruction);
      break;
    case 'revert': {
      if (body.version === report.currentVersion) {
        throw new AppError('bad_request', 'This is already the current version');
      }
      const target = await loadVersionSpec(pool, report.id, body.version);
      if (!target) throw new AppError('not_found', 'Version not found');
      const targetResults = await latestResults(pool, report.id, body.version);
      instruction = `revert to v${body.version}`;
      provisional = target;
      pipeline = (p) => runRevertPipeline(p, context, target, targetResults, body.version);
      break;
    }
    case 'answer_clarification':
      if (!current.clarification) throw new AppError('bad_request', 'This report is not waiting for a clarification');
      instruction = body.answer;
      pipeline = (p) => runClarificationPipeline(p, context, current, body.answer);
      break;
  }

  const ids: ReportIds = await createVersionRecords(pool, { reportId: report.id, userId, instruction, provisional });
  runInBackground(runReportJob(deps, { ids, context, userId, action: body.action, pipeline }));
  return jsonResponse(ids, 202);
}));
