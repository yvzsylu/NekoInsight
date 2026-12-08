/**
 * Runs guard-approved SQL (PROJECT.md §7.2 rules 5–6). Every query runs in its
 * own read-only transaction that is always rolled back:
 *   begin read only; set local role ds_<id>_reader (internal only);
 *   set local statement_timeout; set local search_path; <query>; rollback
 * The extended protocol is forced, so the server itself refuses a string
 * with more than one statement even if one slipped past the guard.
 */
import { postgres, type Sql } from './deps.ts';

export interface QueryColumn {
  name: string;
  type: string;
}

export interface QueryResult {
  columns: QueryColumn[];
  rows: Record<string, unknown>[];
  rowCount: number;
  truncated: boolean;
  durationMs: number;
}

export interface RunOptions {
  /** Guard output (already wrapped with `limit rowCap + 1`). */
  sql: string;
  schema: string;
  rowCap: number;
  timeoutMs: number;
}

/** A query the database refused; `message` is safe to show and to send back to the model for repair. */
export class QueryError extends Error {
  constructor(message: string, readonly code: string | undefined, readonly timedOut: boolean) {
    super(message);
    this.name = 'QueryError';
  }
}

const SCHEMA_PATTERN = /^ds_[0-9a-f]{12}$/;
const IDENTIFIER_PATTERN = /^[a-z_][a-z0-9_]{0,62}$/;

export function readerRoleFor(schema: string): string {
  if (!SCHEMA_PATTERN.test(schema)) throw new Error(`invalid project schema "${schema}"`);
  return `${schema}_reader`;
}

const TYPE_NAMES: Record<number, string> = {
  16: 'boolean',
  20: 'bigint',
  21: 'smallint',
  23: 'integer',
  25: 'text',
  114: 'json',
  700: 'real',
  701: 'double',
  1042: 'text',
  1043: 'text',
  1082: 'date',
  1083: 'time',
  1114: 'timestamp',
  1184: 'timestamptz',
  1186: 'interval',
  1700: 'numeric',
  2950: 'uuid',
  3802: 'jsonb',
};

const NUMERIC_TYPES = new Set([20, 1700]);

/** JSON-friendly values: bigint/numeric as numbers (reports, not ledgers), dates as YYYY-MM-DD. */
export function normalizeValue(oid: number, value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (NUMERIC_TYPES.has(oid) && typeof value === 'string') {
    const n = Number(value);
    return Number.isFinite(n) ? n : value;
  }
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return oid === 1082 ? value.toISOString().slice(0, 10) : value.toISOString();
  }
  if (typeof value === 'bigint') return Number(value);
  return value;
}

class Rollback {
  constructor(readonly result: QueryResult) {}
}

function toQueryError(error: unknown): unknown {
  if (
    error && typeof error === 'object' && 'code' in error && typeof error.code === 'string' && error instanceof Error
  ) {
    const timedOut = error.code === '57014';
    const message = timedOut ? 'query exceeded the time limit' : error.message;
    return new QueryError(message, error.code, timedOut);
  }
  return error;
}

/** Runs one query in a read-only, always-rolled-back transaction. `role` is set when given. */
export async function runReadOnly(pool: Sql, options: RunOptions & { role?: string }): Promise<QueryResult> {
  if (!SCHEMA_PATTERN.test(options.schema) && !IDENTIFIER_PATTERN.test(options.schema)) {
    throw new Error(`invalid schema "${options.schema}"`);
  }
  if (options.role !== undefined && !IDENTIFIER_PATTERN.test(options.role)) throw new Error('invalid role');
  const timeout = Math.max(100, Math.floor(options.timeoutMs));
  const cap = Math.max(1, Math.floor(options.rowCap));
  try {
    await pool.begin('read only', async (tx) => {
      if (options.role) await tx.unsafe(`set local role "${options.role}"`);
      await tx.unsafe(`set local statement_timeout = ${timeout}`);
      await tx.unsafe(`set local idle_in_transaction_session_timeout = ${timeout + 5_000}`);
      await tx.unsafe(`set local search_path = "${options.schema}"`);
      const started = performance.now();
      const result = await tx.unsafe(options.sql, [], { simple: false });
      const durationMs = Math.round(performance.now() - started);
      const columns = result.columns ?? [];
      const rows = Array.from(result).slice(0, cap).map((row) => {
        const out: Record<string, unknown> = {};
        for (const column of columns) {
          out[column.name] = normalizeValue(column.type, (row as Record<string, unknown>)[column.name]);
        }
        return out;
      });
      throw new Rollback({
        columns: columns.map((c) => ({ name: c.name, type: TYPE_NAMES[c.type] ?? 'unknown' })),
        rows,
        rowCount: rows.length,
        truncated: result.length > cap,
        durationMs,
      });
    });
  } catch (error) {
    if (error instanceof Rollback) return error.result;
    throw toQueryError(error);
  }
  throw new Error('read-only transaction finished without a result');
}

let internalPool: Sql | undefined;

/** Pool on SUPABASE_DB_URL (one per isolate). */
export function getInternalPool(dbUrl: string): Sql {
  internalPool ??= postgres(dbUrl, {
    max: 4,
    idle_timeout: 20,
    connect_timeout: 10,
    prepare: false,
    onnotice: () => {},
  });
  return internalPool;
}

/** Closes the internal pool (tests and graceful shutdown). */
export async function closeInternalPool(): Promise<void> {
  await internalPool?.end({ timeout: 2 });
  internalPool = undefined;
}

/** Internal datasets: runs as the project's reader role inside its `ds_<id>` schema. */
export function executeInternal(dbUrl: string, options: RunOptions): Promise<QueryResult> {
  return runReadOnly(getInternalPool(dbUrl), { ...options, role: readerRoleFor(options.schema) });
}

/** Reads a connection URL stored in Vault (never returned to clients or logged). */
export async function loadVaultSecret(dbUrl: string, name: string): Promise<string> {
  const rows = await getInternalPool(dbUrl)`select decrypted_secret from vault.decrypted_secrets where name = ${name}`;
  const secret = rows[0]?.decrypted_secret;
  if (typeof secret !== 'string' || secret.length === 0) throw new Error('data source credentials not found');
  return secret;
}

/** External PostgreSQL: credentials are a read-only user (checked by connect-source); same transaction rules. */
export async function executeExternal(connectionUrl: string, options: RunOptions): Promise<QueryResult> {
  const pool = postgres(connectionUrl, {
    max: 1,
    idle_timeout: 5,
    connect_timeout: 10,
    prepare: false,
    onnotice: () => {},
  });
  try {
    return await runReadOnly(pool, options);
  } finally {
    await pool.end({ timeout: 2 });
  }
}

export type Settled<R> = { ok: true; value: R } | { ok: false; error: unknown };

/** Runs `fn` over items with bounded concurrency; results keep input order and never reject. */
export async function runAll<T, R>(
  items: T[],
  fn: (item: T, index: number) => Promise<R>,
  concurrency = 3,
): Promise<Settled<R>[]> {
  const results: Settled<R>[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      try {
        results[index] = { ok: true, value: await fn(items[index] as T, index) };
      } catch (error) {
        results[index] = { ok: false, error };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}
