import { AppError } from './errors.ts';
import type { SupabaseClient } from './deps.ts';

export interface RateLimits {
  perMinute: number;
  projectDailyCap: number;
}

/**
 * Counts one AI request. Throws `rate_limited` when the user is over the per-minute limit and
 * `daily_cap_reached` when the project has used its daily AI quota.
 */
export async function enforceRateLimit(
  admin: SupabaseClient,
  userId: string,
  projectId: string,
  limits: RateLimits,
): Promise<void> {
  const { data, error } = await admin.rpc('consume_ai_request', {
    p_user_id: userId,
    p_per_minute: limits.perMinute,
    p_project_id: projectId,
    p_project_daily_cap: limits.projectDailyCap,
  });
  if (error) throw new Error(`consume_ai_request failed: ${error.message}`);
  if (data === 'daily_cap') {
    throw new AppError('daily_cap_reached', 'The project has used its AI quota for today', {
      projectDailyCap: limits.projectDailyCap,
    });
  }
  if (data !== 'ok') {
    throw new AppError('rate_limited', 'Too many AI requests, try again shortly', { perMinute: limits.perMinute });
  }
}
