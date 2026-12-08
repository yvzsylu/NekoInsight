import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { dataSourceName, demoDatasetFiles } from '../src/datasets.ts';
import { DEMO_PROJECTS } from '../src/demo.ts';

test('maps every CSV to its project, table name and project-scoped storage path', async () => {
  const root = await mkdtemp(join(tmpdir(), 'datasets-'));
  for (const project of Object.values(DEMO_PROJECTS)) await mkdir(join(root, project.dataset));
  await writeFile(join(root, 'neko_parts', 'order_lines.csv'), 'a\n1\n');
  await writeFile(join(root, 'neko_parts', 'dealers.csv'), 'a\n1\n');
  await writeFile(join(root, 'neko_parts', 'notes.txt'), 'ignored');
  await writeFile(join(root, 'fresh_foods', 'sales.csv'), 'a\n1\n');

  const files = await demoDatasetFiles(root);
  assert.deepEqual(
    files.map((f) => [f.projectName, f.tableName, f.storagePath]),
    [
      ['Neko Parts', 'dealers', `${DEMO_PROJECTS.nekoParts.id}/dealers.csv`],
      ['Neko Parts', 'order_lines', `${DEMO_PROJECTS.nekoParts.id}/order_lines.csv`],
      ['Fresh Foods', 'sales', `${DEMO_PROJECTS.freshFoods.id}/sales.csv`],
    ],
  );
  assert.equal(dataSourceName('Neko Parts'), 'Neko Parts demo data');
});

test('fails clearly when a dataset was not generated', async () => {
  const root = await mkdtemp(join(tmpdir(), 'datasets-'));
  for (const project of Object.values(DEMO_PROJECTS)) await mkdir(join(root, project.dataset));
  await assert.rejects(() => demoDatasetFiles(root), /run npm run datagen/);
});
