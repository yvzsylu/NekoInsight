import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCsv, toCsv } from '../src/csv.ts';

test('round-trips quoting, commas, quotes and newlines', () => {
  const rows = [{ a: 'plain', b: 'with, comma', c: 'say "hi"', d: 'line\nbreak', e: 42, f: null }];
  const parsed = parseCsv(toCsv(['a', 'b', 'c', 'd', 'e', 'f'], rows));
  assert.deepEqual(parsed, [{ a: 'plain', b: 'with, comma', c: 'say "hi"', d: 'line\nbreak', e: '42', f: '' }]);
});

test('keeps Turkish characters', () => {
  const parsed = parseCsv(toCsv(['city'], [{ city: 'İzmir Çiğli Şişli Ğ' }]));
  assert.equal(parsed[0]?.city, 'İzmir Çiğli Şişli Ğ');
});
