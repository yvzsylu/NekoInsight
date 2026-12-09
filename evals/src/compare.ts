/**
 * Execution-accuracy comparison of a generated result set with the expected one.
 * Column names are ignored: each expected column is matched to a generated column
 * with the same values (numbers within tolerance, also when given as a fraction
 * instead of a percentage), then rows are matched as tuples (in order when the
 * question asks for a ranking). Extra generated columns are allowed.
 */

export type Row = Record<string, unknown>;

export interface ResultSet {
  columns: string[];
  rows: Row[];
  truncated?: boolean;
}

export interface CompareOptions {
  ordered?: boolean;
  /** Expected columns that must match; default all. Use it to skip free-form labels. */
  compareColumns?: string[];
}

export interface Comparison {
  match: boolean;
  reason: string;
  /** Expected column → generated column. */
  mapping?: Record<string, string>;
}

type Value = number | string | null;
const SCALES = [1, 100, 0.01];

export function normalize(value: unknown): Value {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'bigint') return Number(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const text = String(value).trim().normalize('NFC');
  if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text);
  // Timestamps at midnight and dates compare as dates.
  const date = /^(\d{4}-\d{2}-\d{2})(?:[ T]00:00:00(?:\.0+)?(?:Z|[+-]00(?::?00)?)?)?$/.exec(text);
  if (date) return date[1]!;
  return text.toLocaleLowerCase('tr');
}

const decimals = (n: number) => {
  const text = String(n);
  return text.includes('.') ? text.split('.')[1]!.length : 0;
};

/**
 * Equal within 0.5 %, or equal once both are rounded to the coarser of their two precisions
 * (-5.06 and -5.1 are the same answer rounded differently).
 */
export function close(a: number, b: number): boolean {
  if (Math.abs(a - b) <= Math.max(0.011, 0.005 * Math.max(Math.abs(a), Math.abs(b)))) return true;
  const places = Math.min(decimals(a), decimals(b));
  if (places === 0) return false;
  const round = (n: number) => Math.round(n * 10 ** places);
  return round(a) === round(b);
}

function equal(a: Value, b: Value, scale: number): boolean {
  if (a === null || b === null) return a === b;
  if (typeof a === 'number' && typeof b === 'number') return close(a, b * scale);
  return scale === 1 && a === b;
}

function sortKey(v: Value): [number, number | string] {
  return v === null ? [0, 0] : typeof v === 'number' ? [1, v] : [2, v];
}

function sorted(values: Value[]): Value[] {
  return [...values].sort((x, y) => {
    const [ka, va] = sortKey(x);
    const [kb, vb] = sortKey(y);
    if (ka !== kb) return ka - kb;
    return va < vb ? -1 : va > vb ? 1 : 0;
  });
}

/** Scales under which two columns hold the same multiset of values. */
function columnScales(expected: Value[], actual: Value[]): number[] {
  const e = sorted(expected);
  return SCALES.filter((scale) => {
    const a = sorted(actual.map((v) => (typeof v === 'number' ? v * scale : v)));
    return e.every((v, i) => equal(v, a[i] ?? null, 1));
  });
}

function rowsMatch(
  expected: Value[][],
  actual: Value[][],
  scales: number[],
  ordered: boolean,
): boolean {
  const same = (e: Value[], a: Value[]) => e.every((v, i) => equal(v, a[i] ?? null, scales[i]!));
  if (ordered) return expected.every((e, i) => same(e, actual[i]!));
  const used = new Set<number>();
  return expected.every((e) => {
    const found = actual.findIndex((a, i) => !used.has(i) && same(e, a));
    if (found < 0) return false;
    used.add(found);
    return true;
  });
}

/**
 * One result row built from every single-row result (KPI cards), so a question whose answer
 * is spread over several KPI blocks can still match. Columns are prefixed with the block id.
 */
export function combineSingleRows(results: { id: string; set: ResultSet }[]): ResultSet | undefined {
  const single = results.filter((r) => r.set.rows.length === 1 && !r.set.truncated);
  if (single.length < 2) return undefined;
  const columns: string[] = [];
  const row: Row = {};
  for (const { id, set } of single) {
    for (const column of set.columns) {
      columns.push(`${id}.${column}`);
      row[`${id}.${column}`] = set.rows[0]![column];
    }
  }
  return { columns, rows: [row] };
}

export function compareResults(expected: ResultSet, actual: ResultSet, options: CompareOptions = {}): Comparison {
  if (actual.truncated) return { match: false, reason: 'generated result was truncated' };
  if (expected.rows.length !== actual.rows.length) {
    return { match: false, reason: `row count ${actual.rows.length}, expected ${expected.rows.length}` };
  }
  const wanted = options.compareColumns ?? expected.columns;
  const col = (rows: Row[], name: string) => rows.map((r) => normalize(r[name]));
  const candidates = wanted.map((e) =>
    actual.columns.flatMap((a) =>
      columnScales(col(expected.rows, e), col(actual.rows, a)).map((scale) => ({ column: a, scale }))
    )
  );
  const missing = wanted.filter((_, i) => candidates[i]!.length === 0);
  if (missing.length > 0) return { match: false, reason: `no generated column matches: ${missing.join(', ')}` };

  const expectedRows = expected.rows.map((r) => wanted.map((c) => normalize(r[c])));
  const chosen: { column: string; scale: number }[] = [];
  const search = (i: number): boolean => {
    if (i === wanted.length) {
      const actualRows = actual.rows.map((r) => chosen.map((c) => normalize(r[c.column])));
      return rowsMatch(expectedRows, actualRows, chosen.map((c) => c.scale), options.ordered ?? false);
    }
    for (const candidate of candidates[i]!) {
      if (chosen.some((c) => c.column === candidate.column)) continue;
      chosen.push(candidate);
      if (search(i + 1)) return true;
      chosen.pop();
    }
    return false;
  };
  if (!search(0)) {
    return {
      match: false,
      reason: options.ordered
        ? 'columns match but rows differ or are in another order'
        : 'columns match but rows differ',
    };
  }
  return { match: true, reason: 'match', mapping: Object.fromEntries(wanted.map((c, i) => [c, chosen[i]!.column])) };
}
