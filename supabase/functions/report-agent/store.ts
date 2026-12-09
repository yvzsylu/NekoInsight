/** Persistence of reports, versions and runs (internal pool; authorization happens before). */
import type { Sql } from '../_shared/deps.ts';
import type { BlockResult, ReportSpec, RunStep } from '../_shared/schemas.ts';

export interface NewReport {
  projectId: string;
  ownerId: string;
  question: string;
  dataSourceId: string;
}

export interface ReportIds {
  reportId: string;
  version: number;
  runId: string;
}

/** Report, version 1 (provisional spec) and a running run, in one transaction. */
export async function createReportRecords(pool: Sql, report: NewReport): Promise<ReportIds> {
  const provisional = {
    title: report.question.slice(0, 160),
    question: report.question,
    dataSourceId: report.dataSourceId,
    assumptions: [],
    blocks: [],
  };
  return await pool.begin(async (tx) => {
    const [row] = await tx`insert into public.reports (project_id, owner_id, title)
      values (${report.projectId}, ${report.ownerId}, ${provisional.title}) returning id`;
    await tx`insert into public.report_versions (report_id, version, instruction, spec, created_by)
      values (${row!.id}, 1, ${report.question}, ${tx.json(provisional)}, ${report.ownerId})`;
    const [run] = await tx`insert into public.report_runs (report_id, version, triggered_by, triggered_by_user, status)
      values (${row!.id}, 1, 'user', ${report.ownerId}, 'running') returning id`;
    return { reportId: row!.id as string, version: 1, runId: run!.id as string };
  });
}

export async function updateSteps(pool: Sql, runId: string, steps: RunStep[]): Promise<void> {
  await pool`update public.report_runs set steps = ${pool.json(steps)} where id = ${runId}`;
}

export interface FinishRun {
  ids: ReportIds;
  status: 'succeeded' | 'needs_clarification' | 'failed';
  spec: ReportSpec | null;
  changeSummary: string | null;
  results: BlockResult[];
  steps: RunStep[];
  durationMs: number;
  tokens: number;
  error: string | null;
}

/** Final state of a version and its run, in one transaction. */
export async function finishRun(pool: Sql, finish: FinishRun): Promise<void> {
  const rowsRead = finish.results.reduce((n, r) => n + r.rowCount, 0);
  await pool.begin(async (tx) => {
    if (finish.spec) {
      await tx`update public.report_versions set spec = ${
        tx.json(finish.spec)
      }, change_summary = coalesce(${finish.changeSummary}, change_summary)
        where report_id = ${finish.ids.reportId} and version = ${finish.ids.version}`;
      await tx`update public.reports set title = ${finish.spec.title}, updated_at = now() where id = ${finish.ids.reportId}`;
    }
    await tx`update public.report_runs set
        status = ${finish.status}::public.run_status,
        steps = ${tx.json(finish.steps)},
        result = ${tx.json({ blocks: finish.results })},
        rows_read = ${rowsRead},
        duration_ms = ${finish.durationMs},
        llm_tokens = ${finish.tokens},
        error = ${finish.error},
        finished_at = now()
      where id = ${finish.ids.runId}`;
  });
}
