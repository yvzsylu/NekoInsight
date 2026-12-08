import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toDictionary } from '../src/dictionary.ts';
import { generateNekoParts } from '../src/neko-parts.ts';

test('dictionary carries descriptions, sensitive flags and insight questions', () => {
  const dataset = generateNekoParts();
  const dictionary = toDictionary(dataset);
  assert.equal(dictionary.tables.length, dataset.tables.length);
  const sensitive = dictionary.tables.flatMap((t) => t.columns.filter((c) => c.sensitive).map((c) => `${t.name}.${c.name}`));
  assert.deepEqual(sensitive.sort(), ['dealers.contact_name', 'dealers.contact_phone', 'dealers.tax_number', 'products.unit_cost']);
  assert.equal(dictionary.questions.length, dataset.insights.length);
  assert.ok(dictionary.questions.every((q) => q.length > 10));
});
