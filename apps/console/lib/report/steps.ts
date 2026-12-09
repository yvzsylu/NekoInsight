import type { RunStatus, RunStep, StepKey } from './schema';

export type TimelineStatus = 'pending' | 'running' | 'done' | 'failed' | 'skipped';

export interface TimelineItem {
  key: StepKey;
  status: TimelineStatus;
  detail?: string;
  durationMs?: number;
}

/** Steps every run shows; repair and guard only appear when the run reports them. */
const BASE: StepKey[] = ['understand', 'plan', 'execute', 'narrate', 'save'];
const ORDER: StepKey[] = ['understand', 'plan', 'guard', 'execute', 'repair', 'narrate', 'save'];

/** Merges the stored steps (latest entry per key wins) with the steps still to come. */
export function buildTimeline(steps: RunStep[], runStatus: RunStatus): TimelineItem[] {
  const latest = new Map<StepKey, RunStep>();
  for (const step of steps) latest.set(step.key, step);
  const finished = runStatus === 'succeeded' || runStatus === 'failed' || runStatus === 'needs_clarification';

  return ORDER.filter((key) => BASE.includes(key) || latest.has(key)).flatMap((key): TimelineItem[] => {
    const step = latest.get(key);
    if (step) {
      // A step still "running" when the run has ended was cut short.
      const status = step.status === 'running' && finished ? 'failed' : step.status;
      return [{ key, status, detail: step.detail, durationMs: step.durationMs }];
    }
    if (!finished) return [{ key, status: 'pending' }];
    // A run that stopped early (clarification, failure) skips the steps it never reached.
    return runStatus === 'succeeded' ? [] : [{ key, status: 'skipped' }];
  });
}

export function timelineProgress(items: TimelineItem[]): { done: number; total: number } {
  return {
    done: items.filter((i) => i.status === 'done' || i.status === 'skipped' || i.status === 'failed').length,
    total: items.length,
  };
}
