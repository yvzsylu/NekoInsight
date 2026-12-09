import type { ReportBlock } from './schema';

export type BlockPreset = 'bar' | 'line' | 'pie' | 'table' | 'chart' | 'top10';

/** One-tap changes that make sense for a block (messages: refine.presets / presetInstructions). */
export function presetsFor(block: ReportBlock): BlockPreset[] {
  switch (block.type) {
    case 'chart':
      return [
        ...(['bar', 'line', 'pie'] as const).filter((p) => p !== block.chart && !(p === 'bar' && block.chart === 'stacked_bar')),
        'table',
        'top10',
      ];
    case 'table':
      return ['chart', 'top10'];
    case 'kpi':
      return [];
  }
}
