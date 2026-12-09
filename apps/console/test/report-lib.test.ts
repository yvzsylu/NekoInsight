import { describe, expect, it } from 'vitest';
import { toChartData } from '@/lib/report/chart-data';
import { formatCell, formatValue, percentChange, toNumber } from '@/lib/report/format';
import { ReportRun } from '@/lib/report/schema';
import { tokenizeSql } from '@/lib/report/sql-tokens';
import { buildTimeline } from '@/lib/report/steps';
import { results, spec } from './fixtures/report';

describe('chart data', () => {
  it('pivots long format (x, series, y) into one column per series', () => {
    const block = spec.blocks.find((b) => b.id === 'monthly');
    if (block?.type !== 'chart') throw new Error('fixture');
    const data = toChartData(block, results.find((r) => r.blockId === 'monthly')!);
    expect(data.series).toEqual(['Marmara', 'Ege']);
    expect(data.rows).toEqual([
      { x: '2026-01', Marmara: 100, Ege: 80 },
      { x: '2026-02', Marmara: 120, Ege: 90.5 },
    ]);
  });

  it('keeps wide format and converts numeric strings', () => {
    const data = toChartData(
      { id: 'c', type: 'chart', title: 'T', sql: 's', chart: 'bar', x: 'd', y: ['a', 'b'] },
      { columns: [{ name: 'd', type: 'date' }], rows: [{ d: '2026-03-01', a: '1.5', b: null }] },
    );
    expect(data.series).toEqual(['a', 'b']);
    expect(data.rows).toEqual([{ x: '1 Mar 2026', a: 1.5, b: null }]);
  });
});

describe('formatting', () => {
  it('formats numbers, currency and percent the Turkish way', () => {
    expect(formatValue(1234567.891)).toBe('1.234.568');
    expect(formatValue(12.345)).toBe('12,35');
    expect(formatValue(999.5, 'currency')).toBe('₺999,50');
    expect(formatValue(12.5, 'percent')).toBe('%12,5');
    expect(formatCell(true)).toBe('Evet');
    expect(formatCell(null)).toBe('–');
    expect(formatCell('0042', 'text')).toBe('0042');
  });

  it('parses numbers defensively', () => {
    expect(toNumber('12.5')).toBe(12.5);
    expect(toNumber('1e3')).toBe(1000);
    expect(toNumber('12 TL')).toBeNull();
    expect(toNumber(Number.NaN)).toBeNull();
    expect(percentChange(110, 100)).toBeCloseTo(10);
    expect(percentChange(5, 0)).toBeNull();
    expect(percentChange(-50, -100)).toBeCloseTo(50);
  });
});

describe('timeline', () => {
  const at = '2026-12-09T10:00:00Z';
  it('lists pending steps while running and adds repair only when it happened', () => {
    const items = buildTimeline([{ key: 'understand', status: 'done', at }, { key: 'repair', status: 'done', at }], 'running');
    expect(items.map((i) => `${i.key}:${i.status}`)).toEqual([
      'understand:done', 'plan:pending', 'execute:pending', 'repair:done', 'narrate:pending', 'save:pending',
    ]);
  });

  it('marks unreached steps skipped and cut-off steps failed when a run stops', () => {
    const items = buildTimeline([{ key: 'understand', status: 'done', at }, { key: 'plan', status: 'running', at }], 'failed');
    expect(items.map((i) => i.status)).toEqual(['done', 'failed', 'skipped', 'skipped', 'skipped']);
  });

  it('keeps the latest entry per step', () => {
    const items = buildTimeline([{ key: 'plan', status: 'running', at }, { key: 'plan', status: 'done', at, durationMs: 9 }], 'succeeded');
    expect(items).toEqual([{ key: 'plan', status: 'done', detail: undefined, durationMs: 9 }]);
  });
});

describe('sql highlighting', () => {
  it('classifies tokens and keeps the text intact', () => {
    const sql = "select region, sum(net) -- toplam\nfrom sales where city = 'İzmir' and qty > 10";
    const tokens = tokenizeSql(sql);
    expect(tokens.map((t) => t.text).join('')).toBe(sql);
    const kind = (text: string) => tokens.find((t) => t.text === text)?.kind;
    expect(kind('select')).toBe('keyword');
    expect(kind('sum')).toBe('function');
    expect(kind("'İzmir'")).toBe('string');
    expect(kind('10')).toBe('number');
    expect(kind('-- toplam')).toBe('comment');
  });
});

describe('run parsing', () => {
  it('tolerates malformed steps or results instead of crashing the page', () => {
    const run = ReportRun.parse({
      id: 'r', version: 1, status: 'succeeded', steps: 'oops', result: { blocks: 'bad' },
      duration_ms: 10, llm_tokens: null, rows_read: null, error: null, created_at: 'x', finished_at: null,
    });
    expect(run.steps).toEqual([]);
    expect(run.result).toBeNull();
  });
});
