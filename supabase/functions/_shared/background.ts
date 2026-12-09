declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void } | undefined;

/**
 * Keeps work running after the response is sent (Supabase Edge Runtime
 * background tasks). Outside the runtime (tests) the promise just runs.
 */
export function runInBackground(task: Promise<unknown>): void {
  const guarded = task.catch((error) => {
    console.error(JSON.stringify({ level: 'error', event: 'background_task_failed', message: String(error) }));
  });
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(guarded);
}
