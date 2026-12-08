import { assert, assertEquals } from 'jsr:@std/assert@1';
import { postgres } from '../_shared/deps.ts';
import { closeInternalPool, executeExternal, getInternalPool, loadVaultSecret } from '../_shared/executor.ts';
import { guardSql } from '../_shared/sql-guard.ts';
import { listTables, verifyReadOnly } from './inspect.ts';
import { storeExternalSource, vaultSecretName } from './store.ts';

const dbUrl = Deno.env.get('SUPABASE_DB_URL');
const PROJECT_ID = 'a1b2c3d4-0001-4000-8000-000000000001';
const password = crypto.randomUUID();

function urlFor(user: string): string {
  const url = new URL(dbUrl!);
  url.username = user;
  url.password = password;
  return url.toString();
}

Deno.test({
  name: 'connect-source (local db as external)',
  ignore: !dbUrl,
  sanitizeResources: false,
  sanitizeOps: false,
}, async (t) => {
  const admin = postgres(dbUrl!, { max: 1, onnotice: () => {} });
  const setup = `
    drop schema if exists ext_demo cascade;
    drop role if exists nk_ext_ro; drop role if exists nk_ext_rw; drop role if exists nk_ext_ddl;
    create schema ext_demo;
    create table ext_demo.orders (id int primary key, region text, amount numeric);
    insert into ext_demo.orders select g, case when g % 2 = 0 then 'Ege' else 'Marmara' end, g from generate_series(1, 40) g;
    create view ext_demo.order_totals as select region, sum(amount) as total from ext_demo.orders group by region;
    analyze ext_demo.orders;
    create role nk_ext_ro login password '${password}';
    create role nk_ext_rw login password '${password}';
    create role nk_ext_ddl login password '${password}';
    grant usage on schema ext_demo to nk_ext_ro, nk_ext_rw, nk_ext_ddl;
    grant select on all tables in schema ext_demo to nk_ext_ro, nk_ext_rw, nk_ext_ddl;
    grant insert on ext_demo.orders to nk_ext_rw;
    grant create on schema ext_demo to nk_ext_ddl;`;
  await admin.unsafe(setup).simple();
  const dataSourceId = crypto.randomUUID();
  const connections: ReturnType<typeof postgres>[] = [];
  const connect = (user: string) => {
    const sql = postgres(urlFor(user), { max: 1, onnotice: () => {} });
    connections.push(sql);
    return sql;
  };
  try {
    await t.step('a read-only user passes and its tables are listed', async () => {
      const ro = connect('nk_ext_ro');
      assertEquals(await verifyReadOnly(ro, 'ext_demo'), { ok: true });
      const tables = await listTables(ro, 'ext_demo');
      assertEquals(tables.map((x) => x.name), ['order_totals', 'orders']);
      const orders = tables.find((x) => x.name === 'orders')!;
      assertEquals(orders.rowEstimate, 40);
      assertEquals(orders.columns.map((c) => [c.name, c.dataType]), [['id', 'integer'], ['region', 'text'], [
        'amount',
        'numeric',
      ]]);
    });

    await t.step('a read-write user is rejected', async () => {
      const verdict = await verifyReadOnly(connect('nk_ext_rw'), 'ext_demo');
      assert(!verdict.ok);
      assert(verdict.reasons.some((r) => r.includes('write to orders')));
    });

    await t.step('a user that can create objects is rejected', async () => {
      const verdict = await verifyReadOnly(connect('nk_ext_ddl'), 'ext_demo');
      assert(!verdict.ok);
      assert(verdict.reasons.some((r) => r.includes('create objects')));
    });

    await t.step('the platform owner role is rejected', async () => {
      const verdict = await verifyReadOnly(admin, 'ext_demo');
      assert(!verdict.ok);
    });

    await t.step('a missing schema is reported', async () => {
      assertEquals(await verifyReadOnly(connect('nk_ext_ro'), 'nope'), {
        ok: false,
        reasons: ['schema "nope" does not exist'],
      });
    });

    await t.step('URL goes to Vault with the dictionary, atomically', async () => {
      const tables = await listTables(connect('nk_ext_ro'), 'ext_demo');
      const [owner] = await admin`select id from public.profiles where email = 'admin@demo.local'`;
      await storeExternalSource(getInternalPool(dbUrl!), {
        dataSourceId,
        projectId: PROJECT_ID,
        name: `External test ${dataSourceId.slice(0, 8)}`,
        schema: 'ext_demo',
        connectionUrl: urlFor('nk_ext_ro'),
        userId: owner!.id,
        tables,
      });
      const [source] =
        await admin`select kind, vault_secret_name, status from public.data_sources where id = ${dataSourceId}`;
      assertEquals(source, { kind: 'postgres', vault_secret_name: vaultSecretName(dataSourceId), status: 'ready' });
      const [count] = await admin`
        select count(*)::int as n from public.dataset_columns c join public.dataset_tables t on t.id = c.table_id
        where t.data_source_id = ${dataSourceId}`;
      assertEquals(count?.n, 5);
      assertEquals(await loadVaultSecret(dbUrl!, vaultSecretName(dataSourceId)), urlFor('nk_ext_ro'));
    });

    await t.step('external execution uses the stored URL in a read-only transaction', async () => {
      const url = await loadVaultSecret(dbUrl!, vaultSecretName(dataSourceId));
      const ctx = {
        schema: 'ext_demo',
        tables: [{ name: 'orders', sensitiveColumns: [] }],
        canSeeSensitive: false,
        rowCap: 10,
      };
      const guarded = await guardSql(
        'select region, sum(amount) as total from orders group by region order by region',
        ctx,
      );
      assert(guarded.ok);
      const result = await executeExternal(url, { sql: guarded.sql, schema: 'ext_demo', rowCap: 10, timeoutMs: 5_000 });
      assertEquals(result.rows, [{ region: 'Ege', total: 420 }, { region: 'Marmara', total: 400 }]);
    });
  } finally {
    for (const c of connections) await c.end();
    await admin`delete from public.data_sources where id = ${dataSourceId}`;
    await admin`delete from vault.secrets where name = ${vaultSecretName(dataSourceId)}`;
    await admin.unsafe(
      `drop schema if exists ext_demo cascade; drop role if exists nk_ext_ro; drop role if exists nk_ext_rw; drop role if exists nk_ext_ddl;`,
    ).simple();
    await admin.end();
    await closeInternalPool();
  }
});
