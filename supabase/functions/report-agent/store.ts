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

export interface StoredReport {
  id: string;
  projectId: string;
  ownerId: string;
  currentVersion: number;
  isSaved: boolean;
}

export async function loadReport(pool: Sql, reportId: string): Promise<StoredReport | undefined> {
  const [row] =
    await pool`select id, project_id, owner_id, current_version, is_saved from public.reports where id = ${reportId}`;
  if (!row) return undefined;
  return {
    id: row.id,
    projectId: row.project_id,
    ownerId: row.owner_id,
    currentVersion: row.current_version,
    isSaved: row.is_saved,
  };
}

export async function loadVersionSpec(pool: Sql, reportId: string, version: number): Promise<ReportSpec | undefined> {
  const [row] =
    await pool`select spec from public.report_versions where report_id = ${reportId} and version = ${version}`;
  return row?.spec as ReportSpec | undefined;
}

/** Block results of the latest successful run of a version, by block id. */
export async function latestResults(pool: Sql, reportId: string, version: number): Promise<Map<string, BlockResult>> {
  const [row] = await pool`select result from public.report_runs
    where report_id = ${reportId} and version = ${version} and status = 'succeeded'
    order by created_at desc limit 1`;
  const blocks = (row?.result as { blocks?: BlockResult[] } | null)?.blocks ?? [];
  return new Map(blocks.filter((b) => !b.error).map((b) => [b.blockId, b]));
}

/**
 * Next version (current + 1, under a row lock so concurrent changes cannot
 * collide) with a provisional spec and a running run; moves current_version.
 */
export async function createVersionRecords(
  pool: Sql,
  input: { reportId: string; userId: string; instruction: string; provisional: ReportSpec },
): Promise<ReportIds> {
  return await pool.begin(async (tx) => {
    const [report] = await tx`select current_version from public.reports where id = ${input.reportId} for update`;
    const [latest] =
      await tx`select coalesce(max(version), 0)::int as v from public.report_versions where report_id = ${input.reportId}`;
    const version = Math.max(report!.current_version as number, latest!.v as number) + 1;
    await tx`insert into public.report_versions (report_id, version, instruction, spec, created_by)
      values (${input.reportId}, ${version}, ${input.instruction.slice(0, 4000)}, ${
      tx.json(input.provisional)
    }, ${input.userId})`;
    await tx`update public.reports set current_version = ${version}, updated_at = now() where id = ${input.reportId}`;
    const [run] = await tx`insert into public.report_runs (report_id, version, triggered_by, triggered_by_user, status)
      values (${input.reportId}, ${version}, 'user', ${input.userId}, 'running') returning id`;
    return { reportId: input.reportId, version, runId: run!.id as string };
  });
}
