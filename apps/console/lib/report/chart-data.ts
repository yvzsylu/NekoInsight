import { formatCell, toNumber } from './format';
import type { BlockResult, ChartBlock } from './schema';

export interface ChartData {
  /** One object per x value: { x: label, [seriesKey]: number }. */
  rows: Array<Record<string, string | number | null>>;
  /** Plotted series, in order. */
  series: string[];
}

/**
 * Turns a result set into chart rows. Long format (x, series, one y) is pivoted to one
 * column per series value; wide format (x, y1…yn) is used as is. y values become numbers.
 */
export function toChartData(block: ChartBlock, result: Pick<BlockResult, 'rows' | 'columns'>): ChartData {
  const xType = result.columns.find((c) => c.name === block.x)?.type ?? '';
  const label = (value: unknown) => formatCell(value, xType);

  if (block.series && block.chart !== 'pie') {
    const y = block.y[0]!;
    const series: string[] = [];
    const byX = new Map<string, Record<string, string | number | null>>();
    for (const row of result.rows) {
      const name = String(row[block.series] ?? '–');
      if (!series.includes(name)) series.push(name);
      const x = label(row[block.x]);
      const entry = byX.get(x) ?? { x };
      entry[name] = toNumber(row[y]);
      byX.set(x, entry);
    }
    return { rows: [...byX.values()], series };
  }

  return {
    rows: result.rows.map((row) => {
      const entry: Record<string, string | number | null> = { x: label(row[block.x]) };
      for (const y of block.y) entry[y] = toNumber(row[y]);
      return entry;
    }),
    series: block.y,
  };
}

/** Chart colours come from the design tokens (chart-1 … chart-6). */
export function seriesColor(index: number): string {
  return `var(--chart-${(index % 6) + 1})`;
}
