import { z } from 'zod';

export const SCHEDULE_TIMEZONE = 'Europe/Istanbul';

export const ScheduleInput = z.discriminatedUnion('frequency', [
  z.object({ frequency: z.literal('daily'), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) }),
  z.object({
    frequency: z.literal('weekly'),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    weekday: z.number().int().min(1).max(7),
  }),
]);
export type ScheduleInput = z.infer<typeof ScheduleInput>;

/** Row for report_schedules (next_run_at is computed by the database trigger). */
export function scheduleRow(input: ScheduleInput, reportId: string, ownerId: string) {
  return {
    report_id: reportId,
    owner_id: ownerId,
    frequency: input.frequency,
    weekday: input.frequency === 'weekly' ? input.weekday : null,
    run_at_local: `${input.time}:00`,
    timezone: SCHEDULE_TIMEZONE,
  };
}

/** ISO weekday (1 = Monday) to its Turkish name. */
export function weekdayName(weekday: number): string {
  // 2024-01-01 was a Monday.
  return new Intl.DateTimeFormat('tr-TR', { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, weekday)));
}

/** "Her gün 08:00" / "Her pazartesi 09:30". */
export function describeSchedule(s: { frequency: 'daily' | 'weekly'; weekday: number | null; run_at_local: string }): string {
  const time = s.run_at_local.slice(0, 5);
  return s.frequency === 'daily' ? `Her gün ${time}` : `Her ${weekdayName(s.weekday ?? 1)} ${time}`;
}
