import type { BlockResult, ReportSpec } from '@/lib/report/schema';

/** A report as the agent produces it for "Bu yıl bölgelere göre ciro" (shapes from the real pipeline). */
export const spec: ReportSpec = {
  title: 'Bölgelere göre ciro',
  question: 'Bu yıl bölgelere göre ciro nasıl?',
  assumptions: ['Ciro, iade edilmeyen siparişlerin net tutarıdır.'],
  blocks: [
    { id: 'total_revenue', type: 'kpi', label: 'Toplam ciro', sql: 'select 1', valueColumn: 'revenue', format: 'currency', compareColumn: 'previous' },
    { id: 'order_count', type: 'kpi', label: 'Sipariş sayısı', sql: 'select 1', valueColumn: 'orders', format: 'number' },
    { id: 'monthly', type: 'chart', title: 'Aylık ciro', sql: 'select 1', chart: 'line', x: 'month', y: ['revenue'], series: 'region' },
    { id: 'by_region', type: 'table', title: 'Bölge tablosu', sql: 'select region, revenue from t', columns: ['region', 'revenue'] },
    { id: 'broken', type: 'chart', title: 'Kırık grafik', sql: 'select 1', chart: 'bar', x: 'a', y: ['b'] },
    { id: 'nothing', type: 'table', title: 'Boş tablo', sql: 'select 1' },
  ],
  narrative: 'Ciro **%12** arttı.\n\n- Marmara önde\n- Ege ikinci',
  suggestions: ['Aylık kırılım göster'],
};

const base = { sql: 'select 1', truncated: false, durationMs: 12, repairs: [] };

export const results: BlockResult[] = [
  { ...base, blockId: 'total_revenue', columns: [{ name: 'revenue', type: 'numeric' }, { name: 'previous', type: 'numeric' }], rows: [{ revenue: '1250000.50', previous: '1000000' }], rowCount: 1 },
  { ...base, blockId: 'order_count', columns: [{ name: 'orders', type: 'bigint' }], rows: [{ orders: 4821 }], rowCount: 1 },
  {
    ...base,
    blockId: 'monthly',
    columns: [{ name: 'month', type: 'text' }, { name: 'region', type: 'text' }, { name: 'revenue', type: 'numeric' }],
    rows: [
      { month: '2026-01', region: 'Marmara', revenue: '100' },
      { month: '2026-01', region: 'Ege', revenue: '80' },
      { month: '2026-02', region: 'Marmara', revenue: '120' },
      { month: '2026-02', region: 'Ege', revenue: '90.5' },
    ],
    rowCount: 4,
  },
  {
    ...base,
    blockId: 'by_region',
    columns: [{ name: 'region', type: 'text' }, { name: 'revenue', type: 'numeric' }, { name: 'hidden', type: 'text' }],
    rows: [{ region: 'Ege', revenue: '170.5', hidden: 'x' }, { region: 'Marmara', revenue: '220', hidden: 'y' }, { region: 'İç Anadolu', revenue: '1000', hidden: 'z' }],
    rowCount: 3,
    truncated: true,
    repairs: [{ error: 'column "regoin" does not exist', sql: 'select region, revenue from t' }],
  },
  { ...base, blockId: 'broken', columns: [], rows: [], rowCount: 0, error: 'relation does not exist' },
  { ...base, blockId: 'nothing', columns: [{ name: 'a', type: 'text' }], rows: [], rowCount: 0 },
];
