import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { writeCsv } from './csv.ts';
import { toDictionary } from './dictionary.ts';
import { generateFreshFoods } from './fresh-foods.ts';
import { generateNekoParts } from './neko-parts.ts';
import { renderReadme } from './readme.ts';

const outDir = join(import.meta.dirname, '..', '..', '..', 'datasets');
const datasets = [generateNekoParts(), generateFreshFoods()];

for (const dataset of datasets) {
  for (const table of dataset.tables) {
    writeCsv(join(outDir, dataset.slug, `${table.name}.csv`), table.columns.map((c) => c.name), table.rows);
    console.log(`${dataset.slug}/${table.name}.csv  ${table.rows.length} rows`);
  }
  writeFileSync(join(outDir, dataset.slug, 'dictionary.json'), `${JSON.stringify(toDictionary(dataset), null, 2)}\n`, 'utf8');
  console.log(`${dataset.slug}/dictionary.json`);
}
writeFileSync(join(outDir, 'README.md'), renderReadme(datasets), 'utf8');
console.log('datasets/README.md');
