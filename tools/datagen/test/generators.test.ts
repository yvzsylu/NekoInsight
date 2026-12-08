import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toCsv } from '../src/csv.ts';
import { generateFreshFoods } from '../src/fresh-foods.ts';
import { generateNekoParts } from '../src/neko-parts.ts';

for (const generate of [generateNekoParts, generateFreshFoods]) {
  test(`${generate.name} is deterministic and well-formed`, () => {
    const first = generate();
    const second = generate();
    for (const [i, table] of first.tables.entries()) {
      const columns = table.columns.map((c) => c.name);
      assert.equal(toCsv(columns, table.rows), toCsv(columns, second.tables[i]?.rows ?? []), table.name);
      assert.ok(table.rows.length > 0, `${table.name} has rows`);
      assert.ok(columns.every((c) => /^[a-z][a-z0-9_]*$/.test(c)), `${table.name} columns are snake_case`);
      for (const row of table.rows.slice(0, 50)) {
        assert.deepEqual(Object.keys(row).sort(), [...columns].sort(), `${table.name} row keys match columns`);
      }
    }
  });
}
