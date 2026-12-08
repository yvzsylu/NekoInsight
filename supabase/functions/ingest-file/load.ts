import type { Sql } from '../_shared/deps.ts';
import type { InferredColumn } from './infer.ts';

const IDENT = /^[a-z_][a-z0-9_]{0,62}$/;
const BATCH_ROWS = 5_000;

function ident(name: string): string {
  if (!IDENT.test(name)) throw new Error(`invalid identifier "${name}"`);
  return `"${name}"`;
}

export interface LoadOptions {
  schema: string;
  table: string;
  columns: InferredColumn[];
  records: Record<string, string | null>[];
  replace: boolean;
}

export async function tableExists(pool: Sql, schema: string, table: string): Promise<boolean> {
  const [row] = await pool`select to_regclass(${`${ident(schema)}.${ident(table)}`}) is not null as exists`;
  return row?.exists === true;
}

/**
 * Creates the table and loads every row in one transaction: a bad value rolls
 * the whole file back. Values are cast by Postgres itself through
 * `jsonb_populate_recordset`, so type parsing matches the server exactly.
 * Read access for the project reader role comes from the schema's default privileges.
 */
export async function loadTable(pool: Sql, options: LoadOptions): Promise<number> {
  const target = `${ident(options.schema)}.${ident(options.table)}`;
  const columnsSql = options.columns.map((c) => `${ident(c.name)} ${c.type}`).join(', ');
  return await pool.begin(async (tx) => {
    if (options.replace) await tx.unsafe(`drop table if exists ${target}`);
    await tx.unsafe(`create table ${target} (${columnsSql})`);
    let loaded = 0;
    for (let start = 0; start < options.records.length; start += BATCH_ROWS) {
      const batch = options.records.slice(start, start + BATCH_ROWS);
      const result = await tx.unsafe(
        `insert into ${target} select * from jsonb_populate_recordset(null::${target}, $1::text::jsonb)`,
        [JSON.stringify(batch)],
      );
      loaded += result.count;
    }
    await tx.unsafe(`analyze ${target}`);
    return loaded;
  });
}
