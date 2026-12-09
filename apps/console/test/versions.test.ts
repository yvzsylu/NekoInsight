import { describe, expect, it } from 'vitest';
import { compareHref, toggleCompare } from '@/lib/report/compare-selection';
import { presetsFor } from '@/lib/report/presets';
import { promotionRows } from '@/lib/report/promote';
import type { ReportSpec } from '@/lib/report/schema';
import { comparePair, diffSpecs } from '@/lib/report/versions';
import { spec } from './fixtures/report';

describe('diffSpecs', () => {
  const v2: ReportSpec = {
    ...spec,
    title: 'Bölgelere göre ciro (Marmara)',
    assumptions: ['Sadece Marmara bölgesi.'],
    blocks: [
      spec.blocks[0]!, // unchanged
      { ...spec.blocks[1]!, sql: 'select  1 ;' } as ReportSpec['blocks'][number], // whitespace and ; only → same
      { ...(spec.blocks[2] as Extract<ReportSpec['blocks'][number], { type: 'chart' }>), chart: 'bar' }, // changed chart type
      { id: 'new_kpi', type: 'kpi', label: 'Yeni', sql: 'select 2', valueColumn: 'v', format: 'number' },
    ],
  };

  it('classifies blocks as same, changed, added and removed', () => {
    const diff = diffSpecs(spec, v2);
    const byId = Object.fromEntries(diff.blocks.map((b) => [b.id, b.change]));
    expect(byId).toEqual({
      total_revenue: 'same',
      order_count: 'same',
      monthly: 'changed',
      new_kpi: 'added',
      by_region: 'removed',
      broken: 'removed',
      nothing: 'removed',
    });
    expect(diff.titleChanged).toBe(true);
    expect(diff.assumptionsAdded).toEqual(['Sadece Marmara bölgesi.']);
    expect(diff.assumptionsRemoved).toEqual(spec.assumptions);
  });

  it('reports no change for identical specs', () => {
    const diff = diffSpecs(spec, structuredClone(spec));
    expect(diff.blocks.every((b) => b.change === 'same')).toBe(true);
    expect(diff.titleChanged).toBe(false);
  });

  it('notices a changed SQL filter', () => {
    const v3 = { ...spec, blocks: spec.blocks.map((b) => (b.id === 'by_region' ? { ...b, sql: `${b.sql} where region = 'Ege'` } : b)) };
    expect(diffSpecs(spec, v3).blocks.find((b) => b.id === 'by_region')?.change).toBe('changed');
  });
});

describe('compare selection', () => {
  it('defaults to the previous and current version, and orders explicit picks', () => {
    expect(comparePair([1, 2, 3])).toEqual([2, 3]);
    expect(comparePair([1, 2, 3], 3, 1)).toEqual([1, 3]);
    expect(comparePair([1, 2, 3], 1, 9)).toEqual([2, 3]);
    expect(comparePair([1, 2, 3], 2, 2)).toEqual([2, 3]);
    expect(comparePair([1])).toBeNull();
  });

  it('keeps at most two picks and builds the link only for two', () => {
    let picked = toggleCompare([], 1);
    picked = toggleCompare(picked, 3);
    picked = toggleCompare(picked, 2);
    expect(picked).toEqual([3, 2]);
    expect(toggleCompare(picked, 3)).toEqual([2]);
    expect(compareHref('r', picked)).toBe('/reports/r/compare?a=2&b=3');
    expect(compareHref('r', [2])).toBeNull();
  });
});

describe('block presets', () => {
  it('offers the other chart types and a table for charts, a chart for tables, nothing for KPIs', () => {
    expect(presetsFor(spec.blocks[2]!)).toEqual(['bar', 'pie', 'table', 'top10']);
    expect(presetsFor(spec.blocks[3]!)).toEqual(['chart', 'top10']);
    expect(presetsFor(spec.blocks[0]!)).toEqual([]);
  });
});

describe('promotionRows', () => {
  const owner = { projectId: 'p', userId: 'u' };
  it('uses the question as is for one block and names blocks when there are several', () => {
    expect(promotionRows(spec, ['by_region'], ' Bölgelere göre ciro ', owner)).toEqual([
      { project_id: 'p', question: 'Bölgelere göre ciro', sql: 'select region, revenue from t', created_by: 'u' },
    ]);
    const rows = promotionRows(spec, ['total_revenue', 'monthly'], 'Ciro', owner);
    expect(rows.map((r) => r.question)).toEqual(['Ciro — Toplam ciro', 'Ciro — Aylık ciro']);
  });
});
