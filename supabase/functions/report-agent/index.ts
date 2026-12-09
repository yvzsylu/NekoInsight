import { logEvent } from '../_shared/audit.ts';
import { handle, requireUser } from '../_shared/auth.ts';
import { runInBackground } from '../_shared/background.ts';
import { AppError, jsonResponse } from '../_shared/errors.ts';
import { getInternalPool } from '../_shared/executor.ts';
import { createProvider } from '../_shared/llm/index.ts';
import { requireProjectRole } from '../_shared/permissions.ts';
import { enforceRateLimit } from '../_shared/rateLimit.ts';
import { readJson } from '../_shared/request.ts';
import { ReportAgentRequest } from '../_shared/schemas.ts';
import { loadContext, todayIstanbul } from './context.ts';
import { runCreateJob, sourceExecutor } from './create.ts';
import { mockNarration, mockPlan } from './mock.ts';
import { createReportRecords } from './store.ts';

Deno.serve(handle(['user'], async ({ req, caller, admin, env }) => {
  const userId = requireUser(caller);
  const body = await readJson(req, ReportAgentRequest);
  if (body.action !== 'create') throw new AppError('bad_request', `Action ${body.action} is not available yet`);

  const role = await requireProjectRole(admin, userId, body.projectId, 'analyst');
  await enforceRateLimit(admin, userId, body.projectId, {
    perMinute: env.AI_RATE_LIMIT_PER_MINUTE,
    projectDailyCap: env.AI_PROJECT_DAILY_CAP,
  });

  const pool = getInternalPool(env.SUPABASE_DB_URL);
  const context = await loadContext(pool, body.projectId, role, todayIstanbul());
  const firstSource = context.sources[0];
  if (!firstSource) throw new AppError('bad_request', 'This project has no approved data yet');

  const ids = await createReportRecords(pool, {
    projectId: body.projectId,
    ownerId: userId,
    question: body.question,
    dataSourceId: firstSource.id,
  });
  const provider = createProvider(env, {
    responders: {
      'report.plan': () => mockPlan(context, body.question),
      'report.narrate': () => mockNarration(),
    },
  });
  runInBackground(runCreateJob({
    pool,
    provider,
    execute: sourceExecutor(env.SUPABASE_DB_URL, env.QUERY_ROW_CAP, env.QUERY_TIMEOUT_MS),
    audit: (event) => logEvent(admin, event),
    rowCap: env.QUERY_ROW_CAP,
  }, { ids, context, question: body.question, userId }));

  return jsonResponse(ids, 202);
}));
