import { AppError } from './errors.ts';
import type { SupabaseClient } from './deps.ts';
import type { ModelTier } from './llm/types.ts';

export interface AiLimits {
  perMinute: number;
  /** Smart-model questions per day across all projects; omit for no budget (always smart). */
  smartDailyBudget?: number;
}

/**
 * Counts one AI request and returns the model tier to use for it: `smart` while today's shared
 * smart budget lasts, then `fast`. Throws `rate_limited` when the user is over the per-minute limit.
 */
export async function admitAiRequest(
  admin: SupabaseClient,
  userId: string,
  projectId: string,
  limits: AiLimits,
): Promise<ModelTier> {
  const { data, error } = await admin.rpc('consume_ai_request', {
    p_user_id: userId,
    p_per_minute: limits.perMinute,
    p_project_id: projectId,
    p_smart_daily_budget: limits.smartDailyBudget ?? null,
  });
  if (error) throw new Error(`consume_ai_request failed: ${error.message}`);
  if (data === 'smart' || data === 'fast') return data;
  throw new AppError('rate_limited', 'Too many AI requests, try again shortly', { perMinute: limits.perMinute });
}
