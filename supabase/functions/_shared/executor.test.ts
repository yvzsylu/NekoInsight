import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { postgres } from './deps.ts';
import {
  closeInternalPool,
  executeInternal,
  getInternalPool,
  normalizeValue,
  QueryError,
  readerRoleFor,
  runAll,
} from './executor.ts';
import { guardSql } from './sql-guard.ts';

Deno.test('reader role is derived only from a valid project schema', () => {
  assertEquals(readerRoleFor('ds_a1b2c3d40001'), 'ds_a1b2c3d40001_reader');
  let threw = 0;
  for (const bad of ['public', 'ds_x"; drop role x; --', 'ds_A1B2C3D40001']) {
    try {
      readerRoleFor(bad);
    } catch {
      threw += 1;
    }
  }
  assertEquals(threw, 3);
});

Deno.test('values are normalized for JSON', () => {
  assertEquals(normalizeValue(1700, '12.50'), 12.5);
  assertEquals(normalizeValue(20, '42'), 42);
  assertEquals(normalizeValue(1082, new Date('2026-03-01T00:00:00Z')), '2026-03-01');
  assertEquals(normalizeValue(1184, new Date('2026-03-01T10:00:00Z')), '2026-03-01T10:00:00.000Z');
  assertEquals(normalizeValue(25, null), null);
  assertEquals(normalizeValue(1700, 'NaN'), 'NaN');
});

Deno.test('runAll keeps order, bounds concurrency and never rejects', async () => {
  let active = 0;
  let peak = 0;
  const results = await runAll([30, 10, 20, 5], async (ms, i) => {
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, ms));
    active -= 1;
    if (i === 2) throw new Error('boom');
    return ms * 2;
  }, 2);
  assertEquals(peak, 2);
  assertEquals(results.map((r) => (r.ok ? r.value : 'err')), [60, 20, 'err', 10]);
});

// ---------------------------------------------------------------------------
// Integration tests against the local database (skipped without SUPABASE_DB_URL)
// ---------------------------------------------------------------------------
const dbUrl = Deno.env.get('SUPABASE_DB_URL');
const schema = 'ds_a1b2c3d40001';
const table = 'zz_executor_probe';
const integration = { ignore: !dbUrl, sanitizeResources: false, sanitizeOps: false };
const options = (sql: string, extra: Partial<{ rowCap: number; timeoutMs: number }> = {}) => ({
  sql,
  schema,
  rowCap: extra.rowCap ?? 100,
  timeoutMs: extra.timeoutMs ?? 5_000,
});

Deno.test({ name: 'executor (local db)', ...integration }, async (t) => {
  const admin = postgres(dbUrl!, { max: 1, onnotice: () => {} });
  await admin.unsafe(`drop table if exists ${schema}.${table}`);
  await admin.unsafe(`create table ${schema}.${table} (id int, region text, amount numeric(12,2), day date)`);
  await admin.unsafe(
    `insert into ${schema}.${table} select g, case when g % 2 = 0 then 'İzmir' else 'Ankara' end, g * 10.5, date '2026-01-01' + g from generate_series(1, 25) g`,
  );
  const guardCtx = { schema, tables: [{ name: table, sensitiveColumns: [] }], canSeeSensitive: false, rowCap: 10 };
  try {
    await t.step('a guarded query returns typed, capped rows', async () => {
      const guarded = await guardSql(
        `select region, sum(amount) as total, min(day) as first_day from ${table} group by region order by region`,
        guardCtx,
      );
      assert(guarded.ok);
      const result = await executeInternal(dbUrl!, options(guarded.sql, { rowCap: 10 }));
      assertEquals(result.columns, [
        { name: 'region', type: 'text' },
        { name: 'total', type: 'numeric' },
        { name: 'first_day', type: 'date' },
      ]);
      assertEquals(result.rows, [
        { region: 'Ankara', total: 1774.5, first_day: '2026-01-02' }, // odd ids: 169 × 10.5
        { region: 'İzmir', total: 1638, first_day: '2026-01-03' }, // even ids: 156 × 10.5
      ]);
      assertEquals(result.truncated, false);
    });

    await t.step('the row cap truncates and reports it', async () => {
      const guarded = await guardSql(`select id from ${table} order by id`, guardCtx);
      assert(guarded.ok);
      const result = await executeInternal(dbUrl!, options(guarded.sql, { rowCap: 10 }));
      assertEquals(result.rowCount, 10);
      assertEquals(result.truncated, true);
      assertEquals(result.rows.at(-1), { id: 10 });
    });

    await t.step('a write fails even when it bypasses the guard', async () => {
      const error = await assertRejects(
        () => executeInternal(dbUrl!, options(`insert into ${table} (id) values (999)`)),
        QueryError,
      );
      assertEquals(error.code, '25006'); // read_only_sql_transaction
      const ddl = await assertRejects(() => executeInternal(dbUrl!, options(`drop table ${table}`)), QueryError);
      assertEquals(ddl.code, '25006');
      const [row] = await admin`select count(*)::int as count from ${admin(schema)}.${admin(table)}`;
      assertEquals(row?.count, 25);
    });

    await t.step('two statements are refused by the server (extended protocol)', async () => {
      const error = await assertRejects(() => executeInternal(dbUrl!, options(`select 1; select 2`)), QueryError);
      assertEquals(error.code, '42601');
    });

    await t.step('the reader role cannot read outside its schema', async () => {
      const error = await assertRejects(
        () => executeInternal(dbUrl!, options('select id from public.profiles')),
        QueryError,
      );
      assertEquals(error.code, '42501');
      const other = await assertRejects(
        () => executeInternal(dbUrl!, options('select 1 from ds_a1b2c3d40002.anything')),
        QueryError,
      );
      assert(['42501', '42P01'].includes(other.code ?? ''));
    });

    await t.step('role and settings do not leak past the transaction', async () => {
      const pool = getInternalPool(dbUrl!);
      const probe =
        "select current_user as u, current_setting('statement_timeout') as t, current_setting('search_path') as p";
      const [before] = await pool.unsafe(probe);
      await executeInternal(dbUrl!, options(`select 1 as x`, { timeoutMs: 1234 }));
      const [after] = await pool.unsafe(probe);
      assertEquals(after?.u, 'postgres');
      assertEquals(after, before);
    });

    await t.step('a slow query times out', async () => {
      const started = performance.now();
      const error = await assertRejects(
        () => executeInternal(dbUrl!, options('select pg_sleep(5)', { timeoutMs: 500 })),
        QueryError,
      );
      assertEquals(error.timedOut, true);
      assertEquals(error.message, 'query exceeded the time limit');
      assert(performance.now() - started < 3_000);
    });
  } finally {
    await admin.unsafe(`drop table if exists ${schema}.${table}`);
    await admin.end();
    await closeInternalPool();
  }
});
