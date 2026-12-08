/** Column naming and type inference for uploaded CSV files. */
import type { Delimiter } from '../_shared/csv.ts';

export type ColumnType = 'boolean' | 'integer' | 'bigint' | 'numeric' | 'date' | 'timestamptz' | 'text';

export interface InferredColumn {
  name: string;
  header: string;
  type: ColumnType;
  nullCount: number;
}

const TURKISH: Record<string, string> = {
  ı: 'i',
  İ: 'i',
  ş: 's',
  Ş: 's',
  ğ: 'g',
  Ğ: 'g',
  ü: 'u',
  Ü: 'u',
  ö: 'o',
  Ö: 'o',
  ç: 'c',
  Ç: 'c',
};

/** Words that would force quoting in model-written SQL; columns named like this get a `_` suffix. */
const RESERVED = new Set(
  ('all analyse analyze and any array as asc asymmetric both case cast check collate column constraint create ' +
    'current_catalog current_date current_role current_time current_timestamp current_user default deferrable desc ' +
    'distinct do else end except false fetch for foreign from grant group having in initially intersect into lateral ' +
    'leading limit localtime localtimestamp not null offset on only or order placing primary references returning ' +
    'select session_user some symmetric table then to trailing true union unique user using variadic when where ' +
    'window with').split(' '),
);

export function toIdentifier(raw: string, fallback: string): string {
  const ascii = raw
    .trim()
    .replace(/[ıİşŞğĞüÜöÖçÇ]/g, (c) => TURKISH[c] ?? c)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  let name = ascii.length === 0 ? fallback : /^[0-9]/.test(ascii) ? `c_${ascii}` : ascii;
  if (name.startsWith('pg_')) name = `c_${name}`;
  name = name.slice(0, 60);
  return RESERVED.has(name) ? `${name}_` : name;
}

/** Unique, SQL-friendly column names for a header row. */
export function columnNames(header: string[]): string[] {
  const used = new Set<string>();
  return header.map((raw, index) => {
    const base = toIdentifier(raw, `column_${index + 1}`);
    let name = base;
    for (let n = 2; used.has(name); n += 1) name = `${base.slice(0, 58)}_${n}`;
    used.add(name);
    return name;
  });
}

const INT = /^-?(0|[1-9][0-9]*)$/;
const DECIMAL_DOT = /^-?(0|[1-9][0-9]*)(\.[0-9]+)?$/;
const DECIMAL_COMMA = /^-?(0|[1-9][0-9]*)(,[0-9]+)?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)?$/;
const BOOLEAN = /^(true|false|t|f)$/i;
const INT4_MAX = 2_147_483_647n;
const INT8_MAX = 9_223_372_036_854_775_807n;

function validDate(value: string): boolean {
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value.slice(0, 10);
}

/** Narrowest type that fits every non-empty value (leading-zero codes stay text). */
export function inferType(values: string[], delimiter: Delimiter): ColumnType {
  const present = values.filter((v) => v !== '');
  if (present.length === 0) return 'text';
  if (present.every((v) => BOOLEAN.test(v))) return 'boolean';
  if (present.every((v) => INT.test(v))) {
    const max = present.reduce((m, v) => {
      const abs = BigInt(v.replace('-', ''));
      return abs > m ? abs : m;
    }, 0n);
    if (max <= INT4_MAX) return 'integer';
    if (max <= INT8_MAX) return 'bigint';
    return 'numeric';
  }
  if (present.every((v) => DECIMAL_DOT.test(v))) return 'numeric';
  if (delimiter === ';' && present.every((v) => DECIMAL_COMMA.test(v))) return 'numeric';
  if (present.every((v) => DATE.test(v) && validDate(v))) return 'date';
  if (present.every((v) => TIMESTAMP.test(v) && validDate(v))) return 'timestamptz';
  return 'text';
}

export function inferColumns(header: string[], rows: string[][], delimiter: Delimiter): InferredColumn[] {
  const names = columnNames(header);
  return names.map((name, index) => {
    const values = rows.map((row) => (row[index] ?? '').trim());
    return {
      name,
      header: header[index] ?? name,
      type: inferType(values, delimiter),
      nullCount: values.filter((v) => v === '').length,
    };
  });
}

/** Row objects keyed by column name; empty → null, comma decimals → dot decimals. */
export function toRecords(rows: string[][], columns: InferredColumn[]): Record<string, string | null>[] {
  return rows.map((row) => {
    const record: Record<string, string | null> = {};
    columns.forEach((column, index) => {
      const value = (row[index] ?? '').trim();
      record[column.name] = value === '' ? null : column.type === 'numeric' ? value.replace(',', '.') : value;
    });
    return record;
  });
}
