/** Column statistics computed with SQL in the data source's own read-only transaction. */
import type { QueryResult, RunOptions } from '../_shared/executor.ts';
import { runAll } from '../_shared/executor.ts';

export interface ColumnInput {
  name: string;
  dataType: string;
}

export interface TableInput {
  name: string;
  columns: ColumnInput[];
}

export interface ColumnStats {
  name: string;
  dataType: string;
  nullRatio: number;
  distinctCount: number;
  min: string | null;
  max: string | null;
  samples: string[];
}

export interface TableStats {
  name: string;
  rowCount: number;
  columns: ColumnStats[];
}

export type Runner = (options: Omit<RunOptions, 'schema'>) => Promise<QueryResult>;

const RANGE_TYPES = /int|numeric|decimal|real|double|float|date|time/;

export function quoteIdent(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

export function statsSql(table: TableInput): string {
  const parts = ['count(*) as n'];
  table.columns.forEach((column, i) => {
    const col = quoteIdent(column.name);
    parts.push(`count(${col}) as c${i}_nn`, `count(distinct ${col}) as c${i}_d`);
    if (RANGE_TYPES.test(column.dataType)) {
      parts.push(`min(${col})::text as c${i}_min`, `max(${col})::text as c${i}_max`);
    }
  });
  return `select ${parts.join(', ')} from ${quoteIdent(table.name)}`;
}

/** Most frequent values kept per column: enough to hold the complete list of a typical category. */
export const SAMPLE_LIMIT = 20;

export function samplesSql(table: TableInput, column: ColumnInput): string {
  const col = quoteIdent(column.name);
  return `select ${col}::text as v from ${
    quoteIdent(table.name)
  } where ${col} is not null group by 1 order by count(*) desc, 1 limit ${SAMPLE_LIMIT}`;
}

/** Runs one aggregate query per table and one top-values query per column (bounded concurrency). */
export async function computeStats(run: Runner, tables: TableInput[], timeoutMs = 15_000): Promise<TableStats[]> {
  return await Promise.all(tables.map(async (table) => {
    const aggregate = await run({ sql: statsSql(table), rowCap: 1, timeoutMs });
    const row = aggregate.rows[0] ?? {};
    const rowCount = Number(row.n ?? 0);
    const samples = await runAll(
      table.columns,
      (column) => run({ sql: samplesSql(table, column), rowCap: SAMPLE_LIMIT, timeoutMs }),
      4,
    );
    return {
      name: table.name,
      rowCount,
      columns: table.columns.map((column, i) => {
        const sample = samples[i];
        return {
          name: column.name,
          dataType: column.dataType,
          nullRatio: rowCount === 0 ? 0 : 1 - Number(row[`c${i}_nn`] ?? 0) / rowCount,
          distinctCount: Number(row[`c${i}_d`] ?? 0),
          min: (row[`c${i}_min`] as string | null | undefined) ?? null,
          max: (row[`c${i}_max`] as string | null | undefined) ?? null,
          samples: sample?.ok ? sample.value.rows.map((r) => String(r.v)) : [],
        };
      }),
    };
  }));
}
