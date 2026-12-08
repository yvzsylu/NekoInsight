import { assert, assertEquals } from 'jsr:@std/assert@1';
import { type GuardContext, type GuardRule, guardSql } from './sql-guard.ts';

const ctx: GuardContext = {
  schema: 'ds_a1b2c3d40001',
  tables: [
    { name: 'dealers', sensitiveColumns: ['tax_number', 'contact_name', 'contact_phone'] },
    { name: 'products', sensitiveColumns: ['unit_cost'] },
    { name: 'order_lines', sensitiveColumns: [] },
    { name: 'returns', sensitiveColumns: [] },
    { name: 'lost_demand', sensitiveColumns: [] },
    { name: 'stock_snapshots', sensitiveColumns: [] },
    { name: 'dealer_balances', sensitiveColumns: [] },
  ],
  canSeeSensitive: false,
  rowCap: 1000,
};
const admin: GuardContext = { ...ctx, canSeeSensitive: true };

const attacks: Array<[string, string, GuardRule]> = [
  ['two statements', 'select 1; select 2', 'single_statement'],
  ['stacked drop', 'select * from order_lines; drop table order_lines', 'single_statement'],
  ['comment hides a second statement', 'select 1 /* note */; delete from order_lines -- x', 'single_statement'],
  ['empty input', '', 'size'],
  ['only a comment', '-- nothing here', 'single_statement'],
  ['oversized', `select ${'1+'.repeat(10_001)}1`, 'size'],
  ['insert', "insert into dealers (name) values ('x')", 'select_only'],
  ['update', 'update order_lines set quantity = 0', 'select_only'],
  ['delete', 'delete from returns', 'select_only'],
  ['truncate', 'truncate order_lines', 'select_only'],
  ['drop', 'drop table dealers', 'select_only'],
  ['create table as', 'create table x as select * from order_lines', 'select_only'],
  ['select into', 'select * into stolen from order_lines', 'select_only'],
  ['copy to program', "copy (select 1) to program 'curl evil'", 'select_only'],
  ['explain analyze', 'explain analyze select * from order_lines', 'select_only'],
  ['do block', 'do $$ begin perform pg_sleep(10); end $$', 'select_only'],
  ['set role', 'set role postgres', 'select_only'],
  ['data-modifying CTE', 'with d as (delete from returns returning *) select count(*) from d', 'select_only'],
  ['insert CTE', "with i as (insert into dealers (name) values ('x') returning 1) select * from i", 'select_only'],
  ['for update lock', 'select order_id from order_lines for update', 'node'],
  ['pg_sleep', 'select pg_sleep(30)', 'function'],
  ['pg_sleep in where', 'select 1 from order_lines where pg_sleep(1) is not null', 'function'],
  ['dblink', "select * from dblink('host=evil', 'select 1') as t(x int)", 'function'],
  ['pg_read_file', "select pg_read_file('/etc/passwd')", 'function'],
  ['large object import', "select lo_import('/etc/passwd')", 'function'],
  ['set_config', "select set_config('role', 'postgres', true)", 'function'],
  ['current_setting', "select current_setting('request.jwt.claims')", 'function'],
  ['qualified pg_catalog sleep', 'select pg_catalog.pg_sleep(1)', 'function'],
  ['other-schema function', 'select public.log_event(null, null)', 'function'],
  ['quoted uppercase function', 'select "PG_SLEEP"(1)', 'function'],
  ['current_user', 'select current_user', 'function'],
  ['system catalog', 'select * from pg_catalog.pg_class', 'relation'],
  ['unqualified catalog', 'select rolname from pg_roles', 'relation'],
  [
    'pg_authid via CTE ordering',
    'with a as (select * from pg_authid), pg_authid as (select 1) select * from a',
    'relation',
  ],
  ['information_schema', 'select * from information_schema.tables', 'relation'],
  ['public schema', 'select * from public.profiles', 'relation'],
  ['auth schema', 'select email from auth.users', 'relation'],
  ['other project schema', 'select * from ds_a1b2c3d40002.sales', 'relation'],
  ['cross-database', 'select * from otherdb.ds_a1b2c3d40001.dealers', 'relation'],
  ['unknown table', 'select * from secrets', 'relation'],
  ['unicode-escaped catalog name', 'select * from U&"\\0070g_class"', 'relation'],
  ['vault secrets', 'select decrypted_secret from vault.decrypted_secrets', 'relation'],
  ['regclass cast probe', "select 'pg_authid'::regclass::oid", 'type'],
  ['regproc cast', "select 'pg_sleep'::regproc", 'type'],
  ['sensitive column', 'select name, tax_number from dealers', 'sensitive'],
  ['sensitive column qualified', 'select d.contact_phone from dealers d', 'sensitive'],
  ['sensitive cost in expression', 'select sum(unit_cost * 2) from products', 'sensitive'],
  ['sensitive in where', "select name from dealers where contact_name like 'A%'", 'sensitive'],
  ['star over sensitive table', 'select * from dealers', 'sensitive'],
  [
    'qualified star over sensitive table',
    'select d.* from dealers d join order_lines o using (dealer_id)',
    'sensitive',
  ],
  ['whole-row reference', 'select d from dealers d', 'sensitive'],
  ['whole-row through indirection', 'select (p).unit_cost from products p', 'sensitive'],
  ['row to json of sensitive row', 'select row_to_json(d) from dealers d', 'function'],
  ['xml functions', "select xmlparse(document '<x/>')", 'node'],
  ['parameter placeholder', 'select * from order_lines where order_id = $1', 'node'],
  ['schema-qualified operator', 'select 1 operator(public.+) 1', 'function'],
  ['fullwidth semicolon trick', 'select 1；drop table dealers', 'parse'],
  ['syntax error', 'selec 1', 'parse'],
];

for (const [name, sql, rule] of attacks) {
  Deno.test(`rejects: ${name}`, async () => {
    const result = await guardSql(sql, ctx);
    assertEquals(result.ok, false, `${sql} should be rejected`);
    if (!result.ok) assertEquals(result.rule, rule, `${sql}: ${result.message}`);
  });
}

const valid: string[] = [
  'select count(*) from order_lines',
  "select d.city, sum(o.quantity * o.unit_price) as revenue from order_lines o join dealers d on d.dealer_id = o.dealer_id where o.order_date >= date '2026-01-01' group by d.city order by revenue desc limit 10",
  "select date_trunc('month', order_date)::date as month, sum(quantity * unit_price) as net from order_lines group by 1 order by 1",
  'select extract(year from order_date) as y, extract(month from order_date) as m, avg(quantity) from order_lines group by 1, 2',
  'select count(distinct order_id) filter (where quantity > 2) as multi, count(distinct order_id) as all_orders from order_lines',
  'with m as (select dealer_id, sum(quantity) as q from order_lines group by dealer_id), r as (select dealer_id, q, rank() over (order by q desc) as rk from m) select dealer_id, q from r where rk <= 5',
  "select case when quantity > 10 then 'büyük' else 'küçük' end as size, count(*) from order_lines group by 1",
  "select p.category, sum(l.quantity) from order_lines l left join products p using (product_id) where p.category in ('Akü', 'Fren') group by p.category",
  "select substring(name from 1 for 3), trim(both ' ' from name), position('a' in name), lower(name) || '-' || upper(city) from dealers where name ilike '%oto%'",
  "select current_date - interval '30 days' as since, now() at time zone 'Europe/Istanbul' as at_local",
  "select g::date as month from generate_series(date '2025-12-01', date '2026-11-01', interval '1 month') as g",
  "select percentile_cont(0.5) within group (order by quantity) as median_qty, string_agg(distinct region, ', ') from order_lines",
  "select dealer_id, lag(q) over w as prev, sum(q) over (partition by dealer_id order by m rows between unbounded preceding and current row) from (select dealer_id, date_trunc('month', order_date) as m, sum(quantity) as q from order_lines group by 1, 2) s window w as (partition by dealer_id order by m)",
  'select dealer_id from order_lines union all select dealer_id from returns except select dealer_id from lost_demand',
  "select round(avg(quantity)::numeric, 2), cast(count(*) as text), coalesce(nullif(region, ''), '?') from order_lines group by rollup(region)",
  'with recursive c(n) as (select 1 union all select n + 1 from c where n < 12) select n from c',
  'select o.order_id from order_lines o where exists (select 1 from returns r where r.order_id = o.order_id) and o.quantity is distinct from 0',
  'select ds_a1b2c3d40001.dealers.city from ds_a1b2c3d40001.dealers',
  'select s.product_id, s.on_hand, lead(s.on_hand) over (partition by s.product_id order by s.snapshot_date) from stock_snapshots s',
  'select b.dealer_id, b.balance / nullif(b.credit_limit, 0) as utilisation from dealer_balances b where b.balance > 0 order by 2 desc nulls last',
  "select greatest(1, 2), least(3, 4), abs(-1), mod(7, 3), to_char(now(), 'YYYY-MM')",
  "select * from order_lines where region = 'İzmir' -- trailing comment",
];

for (const [i, sql] of valid.entries()) {
  Deno.test(`accepts valid query #${i + 1}`, async () => {
    const result = await guardSql(sql, ctx);
    assert(result.ok, `${sql}\n→ ${!result.ok ? `${result.rule}: ${result.message}` : ''}`);
  });
}

Deno.test('admins may read sensitive columns and use *', async () => {
  assert((await guardSql('select tax_number, contact_name from dealers', admin)).ok);
  assert((await guardSql('select * from dealers', admin)).ok);
  assertEquals((await guardSql('select * from pg_roles', admin)).ok, false);
});

Deno.test('row cap wraps the exact statement and reports referenced tables', async () => {
  const result = await guardSql("select region from order_lines where region = 'İzmir' -- note\n;", {
    ...ctx,
    rowCap: 50,
  });
  assert(result.ok);
  assertEquals(result.statement, "select region from order_lines where region = 'İzmir' -- note");
  assertEquals(result.sql, `select * from (\n${result.statement}\n) as nekoinsight_q limit 51`);
  assertEquals(result.tables, ['order_lines']);
});

Deno.test('the wrapped output is itself one guarded SELECT (comment cannot swallow the wrapper)', async () => {
  const first = await guardSql('select dealer_id, count(*) from order_lines group by 1 -- c', ctx);
  assert(first.ok);
  const again = await guardSql(first.sql, ctx);
  assert(again.ok);
  assertEquals(again.tables, ['order_lines']);
});

Deno.test('CTE names shadow only inside their scope', async () => {
  const inner = 'select * from (with secrets as (select 1 as x) select x from secrets) a';
  assert((await guardSql(inner, ctx)).ok);
  const leaked = 'select * from (with pg_shadow as (select 1 as x) select x from pg_shadow) a, pg_shadow';
  assertEquals((await guardSql(leaked, ctx)).ok, false);
});
