import { assert, assertEquals } from 'jsr:@std/assert@1';
import { postgres } from '../_shared/deps.ts';
import { closeInternalPool, executeInternal, getInternalPool } from '../_shared/executor.ts';
import { DictionaryDraft, prepare, profileMessages } from './draft.ts';
import { mockDictionary, semanticTypeFor } from './mock.ts';
import { looksSensitiveName, looksSensitiveValues, maskValue } from './pii.ts';
import { saveProfile } from './save.ts';
import { computeStats, samplesSql, statsSql, type TableStats } from './stats.ts';

Deno.test('PII heuristics catch names and value shapes', () => {
  for (
    const name of ['contact_phone', 'e_posta', 'tax_number', 'tckn', 'iban', 'manager_name', 'unit_cost', 'ad_soyad']
  ) {
    assert(looksSensitiveName(name), name);
  }
  for (const name of ['dealer_id', 'city', 'net_amount', 'order_date', 'brand']) {
    assert(!looksSensitiveName(name), name);
  }
  assert(looksSensitiveValues(['0532 123 45 67', '0212 555 66 77']));
  assert(looksSensitiveValues(['ali@example.com', 'veli@example.com']));
  assert(looksSensitiveValues(['1234567890', '9876543210']));
  assert(!looksSensitiveValues(['İzmir', 'Ankara', 'Bursa']));
  assert(!looksSensitiveValues(['2026-01-02', '2026-01-03'])); // dates are not phone numbers
  assert(!looksSensitiveValues(['1200.50', '99']));
  assertEquals(maskValue('Ayşe Demir 0532-123'), 'Xxxx Xxxxx 9999-999');
});

Deno.test('stats SQL quotes identifiers and only ranges orderable types', () => {
  const sql = statsSql({
    name: 'odd"table',
    columns: [{ name: 'a b', dataType: 'text' }, { name: 'd', dataType: 'date' }],
  });
  assertEquals(
    sql,
    'select count(*) as n, count("a b") as c0_nn, count(distinct "a b") as c0_d, count("d") as c1_nn, count(distinct "d") as c1_d, min("d")::text as c1_min, max("d")::text as c1_max from "odd""table"',
  );
  assert(samplesSql({ name: 't', columns: [] }, { name: 'c', dataType: 'text' }).endsWith('limit 20'));
});

const stats: TableStats[] = [{
  name: 'dealers',
  rowCount: 60,
  columns: [
    {
      name: 'dealer_id',
      dataType: 'text',
      nullRatio: 0,
      distinctCount: 60,
      min: null,
      max: null,
      samples: ['D001', 'D002'],
    },
    {
      name: 'city',
      dataType: 'text',
      nullRatio: 0,
      distinctCount: 8,
      min: null,
      max: null,
      samples: ['İzmir', 'Ankara'],
    },
    {
      name: 'contact_phone',
      dataType: 'text',
      nullRatio: 0,
      distinctCount: 60,
      min: null,
      max: null,
      samples: ['0532 111 22 33'],
    },
    {
      name: 'credit_limit',
      dataType: 'integer',
      nullRatio: 0.1,
      distinctCount: 20,
      min: '100000',
      max: '900000',
      samples: ['250000'],
    },
  ],
}];

Deno.test('least data: schema_only sends no values; sensitive-looking values are masked', () => {
  const none = prepare(stats, 'schema_only', new Set());
  assert(none[0]!.columns.every((c) => c.modelSamples.length === 0 && c.min === null));
  const agg = prepare(stats, 'aggregates', new Set(['dealers.city']));
  const byName = new Map(agg[0]!.columns.map((c) => [c.name, c]));
  assertEquals(byName.get('contact_phone')!.modelSamples, ['9999 999 99 99']);
  assertEquals(byName.get('city')!.modelSamples, ['Xxxxx', 'Xxxxxx']); // already flagged by an admin
  assertEquals(byName.get('credit_limit')!.max, '900000');
  const text = profileMessages('Demo', agg)[0]!.text;
  assert(!text.includes('0532'));
  assert(text.includes('<data>'));
});

Deno.test('mock dictionary is complete and schema-valid', () => {
  const draft = mockDictionary(prepare(stats, 'aggregates', new Set()));
  assert(DictionaryDraft.safeParse(draft).success);
  assertEquals(draft.starterQuestions.length, 10);
  const columns = new Map(draft.tables[0]!.columns.map((c) => [c.name, c]));
  assertEquals(columns.get('dealer_id')!.semanticType, 'id');
  assertEquals(columns.get('contact_phone')!.sensitive, true);
  assertEquals(columns.get('credit_limit')!.semanticType, 'money');
  assertEquals(semanticTypeFor('city', 'text', 8, 60), 'category');
});

const dbUrl = Deno.env.get('SUPABASE_DB_URL');

Deno.test(
  { name: 'profile stats and save (local db)', ignore: !dbUrl, sanitizeResources: false, sanitizeOps: false },
  async () => {
    const admin = postgres(dbUrl!, { max: 1, onnotice: () => {} });
    const [org] = await admin`select id from public.organizations limit 1`;
    const [project] = await admin`insert into public.projects (org_id, name) values (${org!.id}, ${`Profile test ${
      crypto.randomUUID().slice(0, 8)
    }`}) returning id, short_id`;
    const schema = `ds_${project!.short_id}`;
    try {
      await admin.unsafe(
        `create table ${schema}.customers (customer_id text, city text, phone text, spend_amount numeric, joined_on date)`,
      );
      await admin.unsafe(
        `insert into ${schema}.customers select 'C' || g, case when g % 3 = 0 then 'İzmir' else 'Bursa' end,
      '0532 ' || lpad(g::text, 7, '0'), g * 100, date '2026-01-01' + g from generate_series(1, 30) g`,
      );
      const [source] = await admin`insert into public.data_sources (project_id, kind, name, schema_name, status)
      values (${project!.id}, 'upload', 'Test upload', ${schema}, 'ready') returning id`;
      const [table] = await admin`insert into public.dataset_tables (data_source_id, table_name) values (${
        source!.id
      }, 'customers') returning id`;
      const columns = [['customer_id', 'text'], ['city', 'text'], ['phone', 'text'], ['spend_amount', 'numeric'], [
        'joined_on',
        'date',
      ]];
      const columnIds = new Map<string, string>();
      for (const [i, [name, type]] of columns.entries()) {
        const [row] = await admin`insert into public.dataset_columns (table_id, column_name, data_type, ordinal)
        values (${table!.id}, ${name!}, ${type!}, ${i + 1}) returning id`;
        columnIds.set(`customers.${name}`, row!.id);
      }

      const computed = await computeStats(
        (o) => executeInternal(dbUrl!, { ...o, schema }),
        [{ name: 'customers', columns: columns.map(([name, dataType]) => ({ name: name!, dataType: dataType! })) }],
      );
      const city = computed[0]!.columns.find((c) => c.name === 'city')!;
      assertEquals(computed[0]!.rowCount, 30);
      assertEquals(city.distinctCount, 2);
      assertEquals(city.samples, ['Bursa', 'İzmir']);
      assertEquals(computed[0]!.columns.find((c) => c.name === 'joined_on')!.min, '2026-01-02');

      const prepared = prepare(computed, 'aggregates', new Set());
      const summary = await saveProfile(getInternalPool(dbUrl!), {
        dataSourceId: source!.id,
        projectId: project!.id,
        tables: prepared,
        draft: mockDictionary(prepared),
        tableIds: new Map([['customers', table!.id]]),
        columnIds,
      });
      assertEquals(summary, { tables: 1, columns: 5, sensitive: 1, metrics: 1, questions: 10 });
      const [phone] = await admin`select is_sensitive, ai_suggested_sensitive, sample_values, semantic_type
      from public.dataset_columns where id = ${columnIds.get('customers.phone')!}`;
      assertEquals(phone!.is_sensitive, true);
      assert((phone!.sample_values as string[]).every((v) => /^9{4} 9{7}$/.test(v)));
      const [joined] = await admin`select min_value, max_value from public.dataset_columns where id = ${columnIds.get(
        'customers.joined_on',
      )!}`;
      assertEquals(joined, { min_value: '2026-01-02', max_value: '2026-01-31' });
      const [phoneRange] = await admin`select min_value from public.dataset_columns where id = ${columnIds.get(
        'customers.phone',
      )!}`;
      assertEquals(phoneRange!.min_value, null);
      const [tableRow] =
        await admin`select approved, row_count::int, ai_description from public.dataset_tables where id = ${table!.id}`;
      assertEquals(tableRow!.approved, false);
      assertEquals(tableRow!.row_count, 30);
      const [metric] = await admin`select approved, ai_suggested, expression from public.metrics where project_id = ${
        project!.id
      }`;
      assertEquals(metric, { approved: false, ai_suggested: true, expression: 'sum(customers.spend_amount)' });
    } finally {
      await admin`delete from public.projects where id = ${project!.id}`;
      await admin.end();
      await closeInternalPool();
    }
  },
);
