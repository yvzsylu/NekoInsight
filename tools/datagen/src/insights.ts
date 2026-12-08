/**
 * Recomputes every planted insight from the generated CSV rows, so the checks
 * test the files on disk rather than the generator's intentions.
 */
type Rows = Record<string, string>[];
export type LoadTable = (dataset: string, table: string) => Rows;

export interface InsightResult {
  id: string;
  ok: boolean;
  evidence: string;
}

const num = (value: string | undefined): number => Number(value ?? 0);
const month = (date: string | undefined): string => (date ?? '').slice(0, 7);
const inMonths = (date: string | undefined, months: string[]): boolean => months.includes(month(date));
const sum = (rows: Rows, field: string): number => rows.reduce((total, row) => total + num(row[field]), 0);
const pct = (value: number): string => `${(value * 100).toFixed(1)}%`;

function lookup(rows: Rows, key: string): Map<string, Record<string, string>> {
  return new Map(rows.map((row) => [row[key] ?? '', row]));
}

export function checkNekoParts(load: LoadTable): InsightResult[] {
  const lines = load('neko_parts', 'order_lines');
  const products = lookup(load('neko_parts', 'products'), 'product_id');
  const dealers = load('neko_parts', 'dealers');
  const dealerById = lookup(dealers, 'dealer_id');
  const categoryOf = (row: Record<string, string>) => products.get(row.product_id ?? '')?.category ?? '';
  const results: InsightResult[] = [];

  // Battery winter spike and winter-over-winter growth.
  const battery = lines.filter((row) => categoryOf(row) === 'Akü');
  const winter1 = sum(battery.filter((r) => inMonths(r.order_date, ['2024-12', '2025-01', '2025-02'])), 'quantity');
  const winter2 = sum(battery.filter((r) => inMonths(r.order_date, ['2025-12', '2026-01', '2026-02'])), 'quantity');
  const summer = sum(battery.filter((r) => inMonths(r.order_date, ['2026-06', '2026-07', '2026-08'])), 'quantity');
  const growth = winter2 / winter1 - 1;
  results.push({
    id: 'np-battery-winter',
    ok: winter2 / summer > 2 && growth > 0.08 && growth < 0.35,
    evidence: `winter/summer ×${(winter2 / summer).toFixed(2)}, winter 2025-26 vs 2024-25 ${pct(growth)}`,
  });

  // İzmir dealers: last quarter vs previous quarter.
  const byDealerQuarter = new Map<string, { prev: number; last: number }>();
  for (const row of lines) {
    const entry = byDealerQuarter.get(row.dealer_id ?? '') ?? { prev: 0, last: 0 };
    if (inMonths(row.order_date, ['2026-06', '2026-07', '2026-08'])) entry.prev += num(row.net_amount);
    if (inMonths(row.order_date, ['2026-09', '2026-10', '2026-11'])) entry.last += num(row.net_amount);
    byDealerQuarter.set(row.dealer_id ?? '', entry);
  }
  const changes = [...byDealerQuarter.entries()]
    .map(([id, q]) => ({ id, city: dealerById.get(id)?.city ?? '', change: q.last / q.prev - 1 }))
    .sort((a, b) => a.change - b.change);
  const top3 = changes.slice(0, 3);
  const fourth = changes[3];
  results.push({
    id: 'np-izmir-decline',
    ok: top3.every((d) => d.city === 'İzmir' && d.change < -0.25 && d.change > -0.5)
      && fourth !== undefined && fourth.change > -0.18,
    evidence: `top decliners ${top3.map((d) => `${d.id} ${d.city} ${pct(d.change)}`).join(', ')}; next ${fourth ? pct(fourth.change) : '-'}`,
  });

  // Ankara brake-pad brand shift.
  const brakeShare = (city: string, months: string[], brand: string): number => {
    const rows = lines.filter((r) => categoryOf(r) === 'Fren Balatası' && inMonths(r.order_date, months)
      && dealerById.get(r.dealer_id ?? '')?.city === city);
    return rows.filter((r) => products.get(r.product_id ?? '')?.brand === brand).length / rows.length;
  };
  const before = ['2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05'];
  const after = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
  const ankaraBefore = brakeShare('Ankara', before, 'Brembo');
  const ankaraAfter = brakeShare('Ankara', after, 'Brembo');
  const istanbulShift = Math.abs(brakeShare('İstanbul', after, 'Brembo') - brakeShare('İstanbul', before, 'Brembo'));
  results.push({
    id: 'np-ankara-brake-brand',
    ok: ankaraBefore > 0.45 && ankaraAfter < 0.32 && istanbulShift < 0.1,
    evidence: `Ankara Brembo share ${pct(ankaraBefore)} → ${pct(ankaraAfter)}; İstanbul shift ${pct(istanbulShift)}`,
  });

  // Credit limits.
  const balances = load('neko_parts', 'dealer_balances');
  const near = balances
    .map((b) => ({ id: b.dealer_id ?? '', ratio: num(b.outstanding_balance) / num(dealerById.get(b.dealer_id ?? '')?.credit_limit) }))
    .filter((b) => b.ratio >= 0.9);
  results.push({
    id: 'np-credit-limit',
    ok: near.length === 2,
    evidence: near.map((b) => `${b.id} ${pct(b.ratio)}`).join(', '),
  });

  // Filter stock-outs in March 2026.
  const filters = new Set(['Yağ Filtresi', 'Hava Filtresi', 'Polen Filtresi', 'Yakıt Filtresi']);
  const lost = load('neko_parts', 'lost_demand').filter((r) => filters.has(categoryOf(r)));
  const lostByMonth = new Map<string, number>();
  for (const row of lost) lostByMonth.set(month(row.request_date), (lostByMonth.get(month(row.request_date)) ?? 0) + 1);
  const march = lostByMonth.get('2026-03') ?? 0;
  const others = [...lostByMonth.entries()].filter(([m]) => m !== '2026-03').map(([, n]) => n);
  const otherAvg = others.reduce((a, b) => a + b, 0) / Math.max(1, others.length);
  const stock = load('neko_parts', 'stock_snapshots')
    .filter((r) => r.snapshot_date === '2026-03-15' && filters.has(categoryOf(r)));
  const avgStock = sum(stock, 'on_hand_qty') / Math.max(1, stock.length);
  results.push({
    id: 'np-filter-stockout',
    ok: march > otherAvg * 10 && avgStock < 3,
    evidence: `filter lost demand Mar 2026 ${march} vs avg ${otherAvg.toFixed(1)}/month; avg filter stock on 2026-03-15 ${avgStock.toFixed(2)}`,
  });

  return results;
}

export function checkFreshFoods(load: LoadTable): InsightResult[] {
  const sales = load('fresh_foods', 'sales');
  const stores = lookup(load('fresh_foods', 'stores'), 'store_id');
  const products = lookup(load('fresh_foods', 'products'), 'product_id');
  const results: InsightResult[] = [];

  const dairyWaste = load('fresh_foods', 'waste').filter((r) => products.get(r.product_id ?? '')?.category === 'Süt Ürünleri');
  const summer = sum(dairyWaste.filter((r) => inMonths(r.waste_date, ['2026-06', '2026-07', '2026-08'])), 'cost_amount');
  const winter = sum(dairyWaste.filter((r) => inMonths(r.waste_date, ['2025-12', '2026-01', '2026-02'])), 'cost_amount');
  results.push({
    id: 'ff-dairy-summer-waste',
    ok: summer / winter > 2,
    evidence: `dairy waste cost summer/winter ×${(summer / winter).toFixed(2)}`,
  });

  const firstHalf = ['2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05'];
  const secondHalf = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
  const ege = sales.filter((r) => stores.get(r.store_id ?? '')?.region === 'Ege');
  const egeTaze = ege.filter((r) => stores.get(r.store_id ?? '')?.chain === 'Ege Taze');
  const otherEge = ege.filter((r) => stores.get(r.store_id ?? '')?.chain !== 'Ege Taze');
  const half = (rows: Rows, months: string[]) => sum(rows.filter((r) => inMonths(r.sale_date, months)), 'net_amount');
  const egeGrowth = half(ege, secondHalf) / half(ege, firstHalf) - 1;
  const tazeDelta = half(egeTaze, secondHalf) - half(egeTaze, firstHalf);
  const totalDelta = half(ege, secondHalf) - half(ege, firstHalf);
  const otherGrowth = half(otherEge, secondHalf) / half(otherEge, firstHalf) - 1;
  results.push({
    id: 'ff-ege-chain-growth',
    ok: egeGrowth > 0.1 && tazeDelta / totalDelta > 0.8 && Math.abs(otherGrowth) < 0.08,
    evidence: `Ege H2 vs H1 ${pct(egeGrowth)}; Ege Taze share of growth ${pct(tazeDelta / totalDelta)}; other Ege chains ${pct(otherGrowth)}`,
  });

  const byDate = new Map<string, number>();
  for (const row of sales) byDate.set(row.sale_date ?? '', (byDate.get(row.sale_date ?? '') ?? 0) + num(row.net_amount));
  let weekend = 0;
  let weekendDays = 0;
  let weekdayTotal = 0;
  let weekdayDays = 0;
  for (const [date, total] of byDate) {
    const day = new Date(`${date}T00:00:00Z`).getUTCDay();
    if (day === 0 || day === 6) {
      weekend += total;
      weekendDays += 1;
    } else {
      weekdayTotal += total;
      weekdayDays += 1;
    }
  }
  const ratio = weekend / weekendDays / (weekdayTotal / weekdayDays);
  results.push({
    id: 'ff-weekend-pattern',
    ok: ratio > 1.3,
    evidence: `weekend/weekday average daily sales ×${ratio.toFixed(2)}`,
  });

  return results;
}
