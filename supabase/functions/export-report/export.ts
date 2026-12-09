import type { Caller } from '../_shared/auth.ts';
import type { Sql } from '../_shared/deps.ts';
import { AppError } from '../_shared/errors.ts';
import type { BlockResult, ReportSpec } from '../_shared/schemas.ts';

/** Exports at or above this size raise an `export.large` audit event (WF-03 alerts on it). */
export const LARGE_EXPORT_ROWS = 500;

export interface StoredRun {
  id: string;
  reportId: string;
  version: number;
  trigger: 'user' | 'schedule';
  userId: string | null;
  status: string;
  blocks: BlockResult[];
}

export async function loadRun(pool: Sql, runId: string): Promise<StoredRun | undefined> {
  const [row] = await pool`select id, report_id, version, triggered_by, triggered_by_user, status, result
    from public.report_runs where id = ${runId}`;
  if (!row) return undefined;
  return {
    id: row.id,
    reportId: row.report_id,
    version: row.version,
    trigger: row.triggered_by,
    userId: row.triggered_by_user,
    status: row.status,
    blocks: (row.result as { blocks?: BlockResult[] } | null)?.blocks ?? [],
  };
}

/** Users export for themselves; the server caller only exports scheduled runs, as their owner. */
export function exportActor(caller: Caller, run: StoredRun): string {
  if (caller.mode === 'user') return caller.userId;
  if (run.trigger !== 'schedule' || !run.userId) {
    throw new AppError('forbidden', 'Only scheduled runs can be exported here');
  }
  return run.userId;
}

/** The exportable rows of one block: tables and charts with a successful result. */
export function exportableBlock(spec: ReportSpec, run: StoredRun, blockId: string, rowCap: number) {
  const block = spec.blocks.find((b) => b.id === blockId);
  if (!block) throw new AppError('not_found', 'Block not found');
  if (block.type === 'kpi') throw new AppError('bad_request', 'Only table and chart blocks can be exported');
  const result = run.blocks.find((r) => r.blockId === blockId);
  if (!result || result.error) throw new AppError('bad_request', 'This block has no result to export');
  const rows = result.rows.slice(0, rowCap);
  return {
    block,
    columns: result.columns.map((c) => c.name),
    rows,
    truncated: result.truncated || result.rows.length > rows.length,
  };
}
