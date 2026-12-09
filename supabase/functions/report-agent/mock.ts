/**
 * Responders for LLM_PROVIDER=mock (offline demo and end-to-end tests): a
 * generic but valid report built from the dictionary, no question understanding.
 */
import type { Narration, PlannedSpec, ReportSpec } from '../_shared/schemas.ts';
import type { AgentContext, ColumnContext, TableContext } from './context.ts';

function pick(table: TableContext, semantic: string, type?: RegExp): ColumnContext | undefined {
  return table.columns.find((c) => c.semantic === semantic && (!type || type.test(c.type)));
}

export function mockPlan(context: AgentContext, question: string): PlannedSpec {
  const source = context.sources[0];
  if (!source) throw new Error('no data source');
  const candidates = [...source.tables].sort((a, b) => (b.rowCount ?? 0) - (a.rowCount ?? 0));
  const table = candidates.find((t) => pick(t, 'date', /date|time/) && (pick(t, 'money') ?? pick(t, 'measure'))) ??
    candidates[0]!;
  const date = pick(table, 'date', /date|time/);
  const value = pick(table, 'money') ?? pick(table, 'measure');
  const category = pick(table, 'category');
  const blocks: PlannedSpec['blocks'] = [];
  const measure = value ? `round(sum(${value.name})::numeric, 2)` : 'count(*)';
  blocks.push({
    id: 'total',
    type: 'kpi',
    label: value ? `Toplam ${value.name}` : 'Kayıt sayısı',
    sql: `select ${measure} as value from ${table.name}`,
    valueColumn: 'value',
    format: value?.semantic === 'money' ? 'currency' : 'number',
  });
  if (date) {
    blocks.push({
      id: 'by_month',
      type: 'chart',
      title: 'Aylık seyir',
      sql:
        `select date_trunc('month', ${date.name})::date as month, ${measure} as value from ${table.name} group by 1 order by 1`,
      chart: 'line',
      x: 'month',
      y: ['value'],
    });
  }
  if (category) {
    blocks.push({
      id: 'by_category',
      type: 'table',
      title: `${category.name} kırılımı`,
      sql: `select ${category.name}, ${measure} as value from ${table.name} group by 1 order by 2 desc limit 10`,
      columns: [category.name, 'value'],
    });
  }
  return {
    title: question.slice(0, 160),
    question,
    dataSourceId: source.id,
    assumptions: ['Mock mod: soru yorumlanmadı, veri setinin genel özeti üretildi.'],
    blocks,
  };
}

export function mockNarration(): Narration {
  return {
    narrative: 'Mock mod: sonuçlar hesaplandı. Gerçek analiz için LLM_PROVIDER=gemini kullanın.',
    suggestions: ['Geçen yılla karşılaştır', 'Sadece ilk 10'],
  };
}

/** Mock refinements keep the report as it is (offline mode cannot interpret instructions). */
export function mockRefine(current: ReportSpec) {
  // A stored spec carries narration; a planned one must not (strict schema).
  const { narrative: _narrative, suggestions: _suggestions, ...spec } = current;
  return { spec, changeSummary: 'Mock mod: değişiklik uygulanmadı' };
}

export function mockRefineBlock(current: PlannedSpec, blockId: string) {
  const block = current.blocks.find((b) => b.id === blockId) ?? current.blocks[0]!;
  return { block, changeSummary: 'Mock mod: değişiklik uygulanmadı' };
}
