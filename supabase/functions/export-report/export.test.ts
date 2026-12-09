import { assertEquals, assertThrows } from 'jsr:@std/assert@1';
import { AppError } from '../_shared/errors.ts';
import type { BlockResult, ReportSpec } from '../_shared/schemas.ts';
import { csvCell, fileName, toCsv } from './csv.ts';
import { exportableBlock, exportActor, type StoredRun } from './export.ts';

Deno.test('csv: quoting, numbers, nulls and formula injection', () => {
  assertEquals(csvCell('İzmir'), 'İzmir');
  assertEquals(csvCell('a,b'), '"a,b"');
  assertEquals(csvCell('say "hi"'), '"say ""hi"""');
  assertEquals(csvCell('line\nbreak'), '"line\nbreak"');
  assertEquals(csvCell(null), '');
  assertEquals(csvCell(-34.6), '-34.6');
  assertEquals(csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assertEquals(csvCell('+90 532'), "'+90 532");
  assertEquals(csvCell('@sum'), "'@sum");
  assertEquals(toCsv(['a', 'b'], [{ a: 1, b: 'x' }, { a: 2 }]), '﻿a,b\r\n1,x\r\n2,\r\n');
});

Deno.test('csv: file names are ASCII slugs', () => {
  assertEquals(fileName('Kış Akü Satışları 2026', 'by_month'), 'kis-aku-satislari-2026-by-month.csv');
  assertEquals(fileName('***', '__'), 'report-block.csv');
});

const result = (blockId: string, rows: number, error?: string): BlockResult => ({
  blockId,
  sql: 'select 1',
  columns: [{ name: 'n', type: 'int4' }],
  rows: Array.from({ length: rows }, (_, n) => ({ n })),
  rowCount: rows,
  truncated: false,
  durationMs: 1,
  repairs: [],
  ...(error ? { error } : {}),
});
const spec: ReportSpec = {
  title: 't',
  question: 'q',
  dataSourceId: '00000000-0000-4000-8000-000000000001',
  assumptions: [],
  blocks: [
    { id: 'k', type: 'kpi', label: 'K', format: 'number', valueColumn: 'n', sql: 'select 1 as n' },
    { id: 't', type: 'table', title: 'T', columns: ['n'], sql: 'select 1 as n' },
    { id: 'c', type: 'chart', title: 'C', chart: 'bar', x: 'n', y: ['n'], sql: 'select 1 as n' },
  ],
};
const run: StoredRun = {
  id: 'run',
  reportId: 'r',
  version: 1,
  trigger: 'user',
  userId: 'u',
  status: 'succeeded',
  blocks: [result('k', 1), result('t', 5), result('c', 0, 'boom')],
};

Deno.test('exportableBlock: tables and charts with a result, capped', () => {
  const out = exportableBlock(spec, run, 't', 3);
  assertEquals([out.columns, out.rows.length, out.truncated], [['n'], 3, true]);
  assertEquals(exportableBlock(spec, run, 't', 100).truncated, false);
  assertThrows(() => exportableBlock(spec, run, 'k', 100), AppError, 'Only table and chart');
  assertThrows(() => exportableBlock(spec, run, 'c', 100), AppError, 'no result');
  assertThrows(() => exportableBlock(spec, run, 'x', 100), AppError, 'Block not found');
});

Deno.test('exportActor: the server caller only exports scheduled runs, as their owner', () => {
  assertEquals(exportActor({ mode: 'user', userId: 'v', email: null }, run), 'v');
  assertThrows(() => exportActor({ mode: 'secret' }, run), AppError, 'scheduled runs');
  assertEquals(exportActor({ mode: 'secret' }, { ...run, trigger: 'schedule', userId: 'owner' }), 'owner');
});
