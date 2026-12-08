import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeQuestions } from '../src/dictionary.ts';

test('curated questions come first, duplicates (case-insensitive, Turkish) are dropped, max 10', () => {
  const merged = mergeQuestions(['İzmir bayileri neden düştü?', 'Akü satışları'], ['izmir bayileri neden düştü?', ...Array.from({ length: 12 }, (_, i) => `Soru ${i}`)]);
  assert.equal(merged.length, 10);
  assert.equal(merged[0], 'İzmir bayileri neden düştü?');
  assert.equal(merged[1], 'Akü satışları');
  assert.equal(merged[2], 'Soru 0');
});
