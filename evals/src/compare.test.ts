import { assert, assertEquals } from '@std/assert';
import { close, combineSingleRows, compareResults, normalize } from './compare.ts';

const exp = {
  columns: ['city', 'net'],
  rows: [{ city: 'İzmir', net: 1200.5 }, { city: 'Ankara', net: 900 }],
};

Deno.test('normalize: numbers, numeric strings, dates and Turkish case', () => {
  assertEquals(normalize('12.50'), 12.5);
  assertEquals(normalize('2026-03-01 00:00:00+00'), '2026-03-01');
  assertEquals(normalize('İZMİR'), normalize('izmir'));
  assertEquals(normalize(null), null);
});

Deno.test('order-insensitive match with other column names and extra columns', () => {
  const out = compareResults(exp, {
    columns: ['sehir', 'toplam', 'adet'],
    rows: [{ sehir: 'Ankara', toplam: '900.00', adet: 3 }, { sehir: 'izmir', toplam: 1200.49, adet: 4 }],
  });
  assert(out.match, out.reason);
  assertEquals(out.mapping, { city: 'sehir', net: 'toplam' });
});

Deno.test('ordered questions need the same order', () => {
  const swapped = { columns: ['c', 'n'], rows: [{ c: 'Ankara', n: 900 }, { c: 'İzmir', n: 1200.5 }] };
  assert(compareResults(exp, swapped).match);
  assert(!compareResults(exp, swapped, { ordered: true }).match);
});

Deno.test('wrong values, row counts and truncation fail', () => {
  assert(!compareResults(exp, { columns: ['c', 'n'], rows: [{ c: 'İzmir', n: 1300 }, { c: 'Ankara', n: 900 }] }).match);
  assertEquals(compareResults(exp, { columns: ['c'], rows: [{ c: 'İzmir' }] }).reason, 'row count 1, expected 2');
  assert(!compareResults(exp, { ...exp, truncated: true }).match);
});

Deno.test('rows must line up, not only columns', () => {
  const crossed = { columns: ['c', 'n'], rows: [{ c: 'İzmir', n: 900 }, { c: 'Ankara', n: 1200.5 }] };
  assertEquals(compareResults(exp, crossed).reason, 'columns match but rows differ');
});

Deno.test('fractions match percentages; compareColumns skips labels', () => {
  const pct = {
    columns: ['region', 'share'],
    rows: [{ region: 'Ege', share: 47.28 }, { region: 'Marmara', share: 52.72 }],
  };
  const frac = { columns: ['r', 's'], rows: [{ r: 'Ege', s: 0.4728 }, { r: 'Marmara', s: 0.5272 }] };
  assert(compareResults(pct, frac).match);
  const seasons = {
    columns: ['season', 'qty'],
    rows: [{ season: '2024-25', qty: 798 }, { season: '2025-26', qty: 1006 }],
  };
  const labelled = {
    columns: ['donem', 'adet'],
    rows: [{ donem: 'Önceki kış', adet: 798 }, { donem: 'Bu kış', adet: 1006 }],
  };
  assert(!compareResults(seasons, labelled).match);
  assert(compareResults(seasons, labelled, { compareColumns: ['qty'] }).match);
});

Deno.test('a single value matches any column of a one-row result', () => {
  const total = { columns: ['total'], rows: [{ total: 25765123.12 }] };
  assert(compareResults(total, { columns: ['siparis', 'ciro'], rows: [{ siparis: 812, ciro: '25765123.12' }] }).match);
});

Deno.test('rounding to different precisions still matches', () => {
  assert(close(-5.06, -5.1));
  assert(close(47.28, 47.3));
  assert(!close(-5.2, -5.06));
  assert(!close(60, 61));
});

Deno.test('several KPI blocks can answer one single-row question', () => {
  const expected = { columns: ['dealers', 'overdue'], rows: [{ dealers: 60, overdue: 1818784.33 }] };
  const combined = combineSingleRows([
    { id: 'count', set: { columns: ['bayi_sayisi'], rows: [{ bayi_sayisi: 60 }] } },
    { id: 'sum', set: { columns: ['toplam'], rows: [{ toplam: '1818784.33' }] } },
    { id: 'table', set: { columns: ['bolge', 'n'], rows: [{ bolge: 'Ege', n: 1 }, { bolge: 'Marmara', n: 2 }] } },
  ]);
  assert(combined);
  assert(compareResults(expected, combined).match);
  assertEquals(combineSingleRows([{ id: 'one', set: { columns: ['a'], rows: [{ a: 1 }] } }]), undefined);
});
