import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Stores the user's rating for a run. Clients may only update rating and comment (column grant),
 * so an upsert (which also sets the key columns) is not allowed: update first, insert if new.
 */
export async function saveFeedback(
  supabase: SupabaseClient,
  feedback: { runId: string; userId: string; rating: 1 | -1; comment: string | null },
): Promise<boolean> {
  const { data: updated, error } = await supabase
    .from('report_feedback')
    .update({ rating: feedback.rating, comment: feedback.comment })
    .eq('run_id', feedback.runId)
    .eq('user_id', feedback.userId)
    .select('run_id');
  if (error) return false;
  if (updated.length > 0) return true;
  const { error: insertError } = await supabase.from('report_feedback').insert({
    run_id: feedback.runId,
    user_id: feedback.userId,
    rating: feedback.rating,
    comment: feedback.comment,
  });
  return !insertError;
}
