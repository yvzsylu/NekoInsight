import { logEvent } from '../_shared/audit.ts';
import { handle } from '../_shared/auth.ts';
import { AppError } from '../_shared/errors.ts';
import { getInternalPool } from '../_shared/executor.ts';
import { requireProjectRole } from '../_shared/permissions.ts';
import { assertCanReadReport } from '../_shared/reports.ts';
import { readJson } from '../_shared/request.ts';
import { ExportReportRequest } from '../_shared/schemas.ts';
import { loadReport, loadVersionSpec } from '../report-agent/store.ts';
import { fileName, toCsv } from './csv.ts';
import { exportableBlock, exportActor, LARGE_EXPORT_ROWS, loadRun } from './export.ts';

Deno.serve(handle(['user', 'secret'], async ({ req, caller, admin, env }) => {
  const body = await readJson(req, ExportReportRequest);
  const pool = getInternalPool(env.SUPABASE_DB_URL);
  const run = await loadRun(pool, body.runId);
  if (!run) throw new AppError('not_found', 'Run not found');
  const userId = exportActor(caller, run);
  const report = await loadReport(pool, run.reportId);
  if (!report) throw new AppError('not_found', 'Run not found');
  const role = await requireProjectRole(admin, userId, report.projectId, 'viewer');
  assertCanReadReport(role, report, userId);

  const spec = await loadVersionSpec(pool, report.id, run.version);
  if (!spec) throw new AppError('not_found', 'Version not found');
  const out = exportableBlock(spec, run, body.blockId, env.QUERY_ROW_CAP);
  const details = {
    reportId: report.id,
    runId: run.id,
    blockId: body.blockId,
    rows: out.rows.length,
    truncated: out.truncated,
    format: 'csv',
    via: caller.mode,
  };
  const event = { actorId: userId, projectId: report.projectId, entity: 'report_run', entityId: run.id, details };
  await logEvent(admin, { action: 'report.export', ...event });
  if (out.rows.length >= LARGE_EXPORT_ROWS) await logEvent(admin, { action: 'export.large', ...event });

  return new Response(toCsv(out.columns, out.rows), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${fileName(spec.title, body.blockId)}"`,
      'X-NekoInsight-Truncated': String(out.truncated),
      'Access-Control-Expose-Headers': 'Content-Disposition, X-NekoInsight-Truncated',
    },
  });
}));
