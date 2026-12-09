import type { StageStatus } from '@/components/data/stage-list';

/** Status of each step in an ordered flow, given the step now running (or 'done') and whether it failed. */
export function stageStatuses<K extends string>(order: K[], current: K | 'done' | 'idle', failed: boolean): Record<K, StageStatus> {
  const index = current === 'done' ? order.length : current === 'idle' ? -1 : order.indexOf(current);
  return Object.fromEntries(order.map((key, i) => [
    key,
    i < index ? 'done' : i === index ? (failed ? 'failed' : 'running') : 'pending',
  ])) as Record<K, StageStatus>;
}
