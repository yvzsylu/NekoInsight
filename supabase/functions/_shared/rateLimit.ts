import { AppError } from './errors.ts';
import type { SupabaseClient } from './deps.ts';

export interface RateLimits {
  perMinute: number;
  projectDailyCap: number;
}

/** Counts one AI request; throws `rate_limited` when over the per-user or per-project limit. */
export async function enforceRateLimit(
  admin: SupabaseClient,
  userId: string,
  projectId: string,
  limits: RateLimits,
): Promise<void> {
  const { data, error } = await admin.rpc('check_rate_limit', {
    p_user_id: userId,
    p_per_minute: limits.perMinute,
    p_project_id: projectId,
    p_project_daily_cap: limits.projectDailyCap,
  });
  if (error) throw new Error(`check_rate_limit failed: ${error.message}`);
  if (data !== true) {
    throw new AppError('rate_limited', 'Too many AI requests, try again shortly', {
      perMinute: limits.perMinute,
      projectDailyCap: limits.projectDailyCap,
    });
  }
}
