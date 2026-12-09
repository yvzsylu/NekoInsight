import type { RunStep } from '../_shared/schemas.ts';

type StepKey = RunStep['key'];

/** Live step timeline for report_runs.steps; every change is pushed through `emit`. */
export class StepTracker {
  readonly steps: RunStep[] = [];
  readonly #started = new Map<StepKey, number>();

  constructor(private readonly emit: (steps: RunStep[]) => Promise<void>, private readonly now = () => new Date()) {}

  async start(key: StepKey, detail?: string): Promise<void> {
    this.#started.set(key, performance.now());
    this.#upsert({ key, status: 'running', at: this.now().toISOString(), ...(detail ? { detail } : {}) });
    await this.#push();
  }

  async finish(key: StepKey, status: 'done' | 'failed' | 'skipped', detail?: string): Promise<void> {
    const started = this.#started.get(key);
    const durationMs = started === undefined ? undefined : Math.round(performance.now() - started);
    this.#upsert({
      key,
      status,
      at: this.now().toISOString(),
      ...(detail ? { detail: detail.slice(0, 300) } : {}),
      ...(durationMs !== undefined ? { durationMs } : {}),
    });
    await this.#push();
  }

  #upsert(step: RunStep): void {
    const index = this.steps.findIndex((s) => s.key === step.key);
    if (index >= 0) this.steps[index] = step;
    else this.steps.push(step);
  }

  async #push(): Promise<void> {
    try {
      await this.emit([...this.steps]);
    } catch (error) {
      // Progress is best effort; the final save writes the steps again.
      console.warn(JSON.stringify({ level: 'warn', event: 'steps_update_failed', message: String(error) }));
    }
  }
}
