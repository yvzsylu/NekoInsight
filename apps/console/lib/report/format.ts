/** Turkish number formatting for KPI values, table cells and chart axes. */
const LOCALE = 'tr-TR';

/** Postgres numerics arrive as strings; anything that is not a finite number becomes null. */
export function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '' && /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(value.trim())) {
    return Number(value);
  }
  return null;
}

export type ValueFormat = 'number' | 'currency' | 'percent';

const fractionDigits = (n: number) => (Number.isInteger(n) ? 0 : Math.abs(n) >= 100 ? 0 : 2);

/** Percent values are already in percent (12.5 means 12.5 %), see the planning prompt. */
export function formatValue(value: number, format: ValueFormat = 'number'): string {
  switch (format) {
    case 'currency':
      return new Intl.NumberFormat(LOCALE, {
        style: 'currency',
        currency: 'TRY',
        maximumFractionDigits: Math.abs(value) >= 1000 ? 0 : 2,
      }).format(value);
    case 'percent':
      return new Intl.NumberFormat(LOCALE, { style: 'percent', maximumFractionDigits: 1 }).format(value / 100);
    case 'number':
      return new Intl.NumberFormat(LOCALE, { maximumFractionDigits: fractionDigits(value) }).format(value);
  }
}

/** Short axis labels: 1,2 B / 3,4 Mn. */
export function formatCompact(value: number): string {
  return new Intl.NumberFormat(LOCALE, { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

/** Relative change from compare to value in percent, or null when it is undefined. */
export function percentChange(value: number, compare: number): number | null {
  if (compare === 0) return null;
  return ((value - compare) / Math.abs(compare)) * 100;
}

const DATE_TYPES = new Set(['date', 'timestamp', 'timestamptz', 'timestamp without time zone', 'timestamp with time zone']);
const NUMBER_TYPES = /^(int|integer|bigint|smallint|numeric|decimal|real|double|float|int2|int4|int8|float4|float8)/i;

export function isNumericType(type: string): boolean {
  return NUMBER_TYPES.test(type);
}

/** One table cell or chart label as text. */
export function formatCell(value: unknown, type = ''): string {
  if (value === null || value === undefined) return '–';
  if (typeof value === 'boolean') return value ? 'Evet' : 'Hayır';
  if (DATE_TYPES.has(type.toLowerCase()) && typeof value === 'string') return formatDate(value, type);
  const n = isNumericType(type) || typeof value === 'number' ? toNumber(value) : null;
  if (n !== null) return formatValue(n);
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function formatDate(value: string, type: string): string {
  const date = new Date(type.toLowerCase() === 'date' ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(LOCALE, {
    dateStyle: 'medium',
    ...(type.toLowerCase() === 'date' ? {} : { timeStyle: 'short' }),
    timeZone: 'Europe/Istanbul',
  }).format(date);
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 }).format(ms / 1000)} sn`;
}
