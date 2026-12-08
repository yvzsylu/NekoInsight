import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCsv } from './csv.ts';
import { checkFreshFoods, checkNekoParts, type LoadTable } from './insights.ts';

const dataDir = join(import.meta.dirname, '..', '..', '..', 'datasets');
const cache = new Map<string, Record<string, string>[]>();
const load: LoadTable = (dataset, table) => {
  const key = `${dataset}/${table}`;
  let rows = cache.get(key);
  if (!rows) {
    rows = parseCsv(readFileSync(join(dataDir, dataset, `${table}.csv`), 'utf8'));
    cache.set(key, rows);
  }
  return rows;
};

const results = [...checkNekoParts(load), ...checkFreshFoods(load)];
for (const result of results) {
  console.log(`${result.ok ? 'PASS' : 'FAIL'}  ${result.id}  ${result.evidence}`);
}
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed}/${results.length} planted insights present`);
process.exitCode = failed === 0 ? 0 : 1;
