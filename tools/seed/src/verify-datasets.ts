import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import postgres from 'postgres';
import { demoDatasetFiles } from './datasets.ts';
import { requireEnv } from './env.ts';

/** Checks CSV data rows == dictionary row_count == rows in the project schema, for every demo table. */
const files = await demoDatasetFiles(join(import.meta.dirname, '..', '..', '..', 'datasets'));
const sql = postgres(requireEnv('SUPABASE_DB_URL'), { max: 1, onnotice: () => {} });
let failures = 0;
try {
  for (const file of files) {
    const csvRows = (await readFile(file.path, 'utf8')).split('\n').filter((line) => line.length > 0).length - 1;
    const [meta] = await sql`
      select t.row_count::int as row_count, p.short_id
      from public.dataset_tables t
      join public.data_sources s on s.id = t.data_source_id
      join public.projects p on p.id = s.project_id
      where p.id = ${file.projectId} and t.table_name = ${file.tableName}`;
    const actual = meta
      ? (await sql`select count(*)::int as n from ${sql(`ds_${meta.short_id}`)}.${sql(file.tableName)}`)[0]?.n
      : undefined;
    const ok = meta?.row_count === csvRows && actual === csvRows;
    if (!ok) failures += 1;
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${file.projectName.padEnd(12)} ${file.tableName.padEnd(16)} csv=${csvRows} dictionary=${meta?.row_count} table=${actual}`);
  }
} finally {
  await sql.end();
}
if (failures > 0) {
  console.error(`${failures} dataset table(s) do not match`);
  process.exit(1);
}
