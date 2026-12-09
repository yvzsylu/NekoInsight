import type { ReportBlock } from './schema';

export function blockTitleOf(block: ReportBlock): string {
  return block.type === 'kpi' ? block.label : block.title;
}
