import type { Sql } from '../_shared/deps.ts';
import type { RunStep } from '../_shared/schemas.ts';
import type { RerunOutcome } from './rerun.ts';

export interface Schedule {
  id: string;
  reportId: string;
  ownerId: string;
  active: boolean;
}

export async function loadSchedule(pool: Sql, scheduleId: string): Promise<Schedule | undefined> {
  const [row] =
    await pool`select id, report_id, owner_id, active from public.report_schedules where id = ${scheduleId}`;
  return row ? { id: row.id, reportId: row.report_id, ownerId: row.owner_id, active: row.active } : undefined;
}

export async function createRun(
  pool: Sql,
  input: { reportId: string; version: number; trigger: 'user' | 'schedule'; userId: string },
): Promise<string> {
  const [run] = await pool`insert into public.report_runs (report_id, version, triggered_by, triggered_by_user, status)
    values (${input.reportId}, ${input.version}, ${input.trigger}::public.run_trigger, ${input.userId}, 'running')
    returning id`;
  return run!.id as string;
}

export async function finishRerun(
  pool: Sql,
  runId: string,
  outcome: RerunOutcome,
  steps: RunStep[],
  durationMs: number,
): Promise<void> {
  const result = {
    blocks: outcome.results,
    ...(outcome.narrative ? { narrative: outcome.narrative, suggestions: outcome.suggestions } : {}),
  };
  await pool`update public.report_runs set
      status = ${outcome.status}::public.run_status,
      steps = ${pool.json(steps)},
      result = ${pool.json(result)},
      rows_read = ${outcome.results.reduce((n, r) => n + r.rowCount, 0)},
      duration_ms = ${durationMs},
      llm_tokens = ${outcome.usage.totalTokens},
      error = ${outcome.error ?? null},
      finished_at = now()
    where id = ${runId}`;
}
