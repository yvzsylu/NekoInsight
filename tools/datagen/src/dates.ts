/** Calendar helpers on UTC dates; all dataset dates are plain `YYYY-MM-DD`. */
const DAY_MS = 86_400_000;

export function parseDate(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

export function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

/** First day of each month from `start` (inclusive) for `count` months. */
export function monthStarts(start: string, count: number): Date[] {
  const first = parseDate(start);
  return Array.from({ length: count }, (_, i) =>
    new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + i, 1)));
}

export function daysInMonth(monthStart: Date): Date[] {
  const year = monthStart.getUTCFullYear();
  const month = monthStart.getUTCMonth();
  const days: Date[] = [];
  for (let d = new Date(Date.UTC(year, month, 1)); d.getUTCMonth() === month; d = addDays(d, 1)) {
    days.push(d);
  }
  return days;
}

/** `YYYY-MM` */
export function monthKey(date: Date | string): string {
  return (typeof date === 'string' ? date : isoDate(date)).slice(0, 7);
}

/** 1 = January … 12 = December */
export function monthNumber(date: Date): number {
  return date.getUTCMonth() + 1;
}

/** 0 = Sunday … 6 = Saturday */
export function weekday(date: Date): number {
  return date.getUTCDay();
}
