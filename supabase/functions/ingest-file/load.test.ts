import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { postgres } from '../_shared/deps.ts';
import { inferColumns, toRecords } from './infer.ts';
import { loadTable, tableExists } from './load.ts';

const dbUrl = Deno.env.get('SUPABASE_DB_URL');
const schema = 'ds_a1b2c3d40001';

Deno.test({ name: 'loadTable (local db)', ignore: !dbUrl, sanitizeResources: false, sanitizeOps: false }, async (t) => {
  const pool = postgres(dbUrl!, { max: 2, onnotice: () => {} });
  const table = 'zz_ingest_probe';
  const header = ['id', 'city', 'amount', 'day'];
  const rows = Array.from(
    { length: 12_345 },
    (_, i) => [String(i + 1), i % 2 ? 'İzmir' : 'Ankara', `${i}.25`, '2026-03-01'],
  );
  const columns = inferColumns(header, rows, ',');
  try {
    await t.step('creates the table, loads every batch and grants the reader', async () => {
      const loaded = await loadTable(pool, {
        schema,
        table,
        columns,
        records: toRecords(rows, columns),
        replace: true,
      });
      assertEquals(loaded, 12_345);
      const [row] = await pool.unsafe(
        `select count(*)::int as n, sum(amount)::numeric as total, min(day)::text as day from ${schema}.${table}`,
      );
      assertEquals(row?.n, 12_345);
      assertEquals(row?.day, '2026-03-01');
      const [grant] =
        await pool`select has_table_privilege(${`${schema}_reader`}, ${`${schema}.${table}`}, 'select') as ok`;
      assertEquals(grant?.ok, true);
    });

    await t.step('without replace an existing table is not overwritten', async () => {
      assertEquals(await tableExists(pool, schema, table), true);
      await assertRejects(() => loadTable(pool, { schema, table, columns, records: [], replace: false }));
    });

    await t.step('a bad value rolls the whole file back', async () => {
      const bad = toRecords([['1', 'x', '1.0', '2026-01-01'], ['2', 'y', 'not-a-number', '2026-01-02']], columns);
      await assertRejects(() =>
        loadTable(pool, { schema, table: 'zz_ingest_bad', columns, records: bad, replace: true })
      );
      assertEquals(await tableExists(pool, schema, 'zz_ingest_bad'), false);
    });
  } finally {
    await pool.unsafe(`drop table if exists ${schema}.${table}`);
    await pool.end();
  }
});
