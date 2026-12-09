import type { Caller } from '../_shared/auth.ts';
import { AppError } from '../_shared/errors.ts';
import type { BlockResult, ReportSpec } from '../_shared/schemas.ts';
import type { Schedule } from './store.ts';

export interface Actor {
  userId: string;
  trigger: 'user' | 'schedule';
  scheduleId: string | null;
}

/**
 * Who a run acts for. Users act for themselves; the trusted server caller (n8n)
 * may only act for the owner of an active schedule of the requested report.
 */
export function resolveActor(
  caller: Caller,
  body: { reportId: string; scheduleId?: string },
  schedule: Schedule | undefined,
): Actor {
  if (caller.mode === 'user') {
    if (body.scheduleId) throw new AppError('bad_request', 'scheduleId is for scheduled runs only');
    return { userId: caller.userId, trigger: 'user', scheduleId: null };
  }
  if (!body.scheduleId) throw new AppError('bad_request', 'Scheduled runs need a scheduleId');
  if (!schedule || schedule.reportId !== body.reportId) throw new AppError('not_found', 'Schedule not found');
  if (!schedule.active) throw new AppError('conflict', 'Schedule is not active');
  return { userId: schedule.ownerId, trigger: 'schedule', scheduleId: schedule.id };
}

/** Blocks with their fresh results, without SQL (callers such as the email workflow do not need it). */
export function publicBlocks(spec: ReportSpec, results: BlockResult[]) {
  const byId = new Map(results.map((r) => [r.blockId, r]));
  return spec.blocks.map(({ sql: _sql, ...block }) => {
    const r = byId.get(block.id);
    return {
      ...block,
      result: r
        ? { columns: r.columns, rows: r.rows, rowCount: r.rowCount, truncated: r.truncated, error: r.error ?? null }
        : null,
    };
  });
}
