/**
 * Neko Parts: automotive spare parts distributor selling to 60 dealers in 8 cities.
 * 24 months of orders (2024-12 … 2026-11) so that winter-over-winter questions work.
 */
import type { Row } from './csv.ts';
import { addDays, daysInMonth, isoDate, monthKey, monthNumber, monthStarts, parseDate, weekday } from './dates.ts';
import { mobilePhone, personName, SURNAMES, unique } from './names.ts';
import { between, createRng, digits, int, pick, round2, weightedPick, type Rng } from './random.ts';
import type { Dataset, TableOutput } from './types.ts';

export const NEKO_PARTS_SEED = 20261209;
export const PERIOD = { from: '2024-12-01', to: '2026-11-30' } as const;
const MONTHS = 24;

const CITIES = [
  { city: 'İstanbul', region: 'Marmara', dealers: 14 },
  { city: 'Ankara', region: 'İç Anadolu', dealers: 10 },
  { city: 'İzmir', region: 'Ege', dealers: 9 },
  { city: 'Bursa', region: 'Marmara', dealers: 7 },
  { city: 'Antalya', region: 'Akdeniz', dealers: 6 },
  { city: 'Adana', region: 'Akdeniz', dealers: 5 },
  { city: 'Konya', region: 'İç Anadolu', dealers: 5 },
  { city: 'Gaziantep', region: 'Güneydoğu Anadolu', dealers: 4 },
] as const;

const DEALER_SUFFIXES = ['Oto Yedek Parça', 'Otomotiv', 'Oto Market', 'Yedek Parça Ltd. Şti.', 'Oto Sanayi'];

const VEHICLES = [
  'Fiat Egea', 'Renault Clio', 'Renault Megane', 'Toyota Corolla', 'Volkswagen Passat', 'Ford Focus',
  'Hyundai i20', 'Opel Astra', 'Dacia Duster', 'Honda Civic', 'Peugeot 301', 'Volkswagen Golf',
];

interface Category {
  name: string;
  products: number;
  brands: string[];
  weight: number;
  price: [number, number];
  quantity: [number, number];
  /** Month (1-12) → demand multiplier; missing months are 1. */
  season?: Partial<Record<number, number>>;
  variants: (rng: Rng, brand: string) => string;
}

const vehicleVariant = (label: string) => (rng: Rng, brand: string) => `${brand} ${label} (${pick(rng, VEHICLES)})`;
const FILTER_CATEGORIES = ['Yağ Filtresi', 'Hava Filtresi', 'Polen Filtresi', 'Yakıt Filtresi'];

const CATEGORIES: Category[] = [
  {
    name: 'Akü', products: 30, brands: ['Varta', 'Mutlu Akü', 'Bosch'], weight: 6, price: [2500, 6500], quantity: [1, 4],
    season: { 11: 1.5, 12: 2.3, 1: 2.6, 2: 2.0, 3: 1.1, 4: 0.8, 5: 0.8, 6: 0.8, 7: 0.8, 8: 0.8, 9: 0.8, 10: 0.9 },
    variants: (rng, brand) => `${brand} ${pick(rng, [45, 50, 60, 72, 74, 90, 100])}Ah ${pick(rng, ['Standart', 'EFB', 'AGM'])} Akü`,
  },
  { name: 'Fren Balatası', products: 40, brands: ['Brembo', 'TRW', 'Bosch'], weight: 12, price: [900, 2600], quantity: [1, 6],
    variants: (rng, brand) => `${brand} ${pick(rng, ['Ön', 'Arka'])} Fren Balatası (${pick(rng, VEHICLES)})` },
  { name: 'Fren Diski', products: 30, brands: ['Brembo', 'TRW'], weight: 6, price: [1500, 4200], quantity: [1, 4],
    variants: (rng, brand) => `${brand} ${pick(rng, ['Ön', 'Arka'])} Fren Diski (${pick(rng, VEHICLES)})` },
  { name: 'Yağ Filtresi', products: 32, brands: ['Mann-Filter', 'Mahle', 'Bosch'], weight: 12, price: [180, 650], quantity: [2, 12],
    variants: vehicleVariant('Yağ Filtresi') },
  { name: 'Hava Filtresi', products: 32, brands: ['Mann-Filter', 'Mahle', 'Bosch'], weight: 9, price: [250, 900], quantity: [2, 10],
    variants: vehicleVariant('Hava Filtresi') },
  { name: 'Polen Filtresi', products: 24, brands: ['Mann-Filter', 'Mahle'], weight: 5, price: [200, 700], quantity: [2, 10],
    season: { 4: 1.4, 5: 1.5, 6: 1.3 }, variants: vehicleVariant('Polen Filtresi') },
  { name: 'Yakıt Filtresi', products: 24, brands: ['Mann-Filter', 'Bosch'], weight: 5, price: [300, 1100], quantity: [1, 8],
    variants: vehicleVariant('Yakıt Filtresi') },
  { name: 'Buji', products: 24, brands: ['NGK', 'Bosch'], weight: 7, price: [150, 600], quantity: [4, 16],
    variants: (rng, brand) => `${brand} ${pick(rng, ['Standart', 'İridyum', 'Platin'])} Buji (${pick(rng, VEHICLES)})` },
  { name: 'Amortisör', products: 30, brands: ['Sachs', 'TRW'], weight: 5, price: [1800, 5200], quantity: [1, 4],
    variants: (rng, brand) => `${brand} ${pick(rng, ['Ön', 'Arka'])} Amortisör (${pick(rng, VEHICLES)})` },
  { name: 'Debriyaj Seti', products: 24, brands: ['Sachs', 'Valeo'], weight: 3, price: [4500, 12000], quantity: [1, 2],
    variants: vehicleVariant('Debriyaj Seti') },
  { name: 'Triger Seti', products: 24, brands: ['Valeo', 'Mahle'], weight: 3, price: [3000, 9000], quantity: [1, 2],
    variants: vehicleVariant('Triger Seti') },
  { name: 'Silecek', products: 24, brands: ['Bosch', 'Valeo'], weight: 6, price: [250, 900], quantity: [2, 10],
    season: { 10: 1.4, 11: 1.6, 12: 1.5, 1: 1.4, 2: 1.3, 6: 0.7, 7: 0.7, 8: 0.7 },
    variants: (rng, brand) => `${brand} ${pick(rng, ['Muz Tipi', 'Telli', 'Arka Cam'])} Silecek ${pick(rng, [400, 450, 500, 550, 600, 650])} mm` },
  { name: 'Far Ampulü', products: 18, brands: ['Philips', 'Bosch'], weight: 6, price: [120, 750], quantity: [2, 20],
    variants: (rng, brand) => `${brand} ${pick(rng, ['H1', 'H4', 'H7', 'H11', 'D2S'])} ${pick(rng, ['Standart', 'Xenon Etkili', 'LED', 'Uzun Ömür'])} Far Ampulü` },
  { name: 'Motor Yağı', products: 26, brands: ['Castrol'], weight: 10, price: [600, 2800], quantity: [2, 12],
    variants: (rng, brand) => `${brand} ${pick(rng, ['Magnatec', 'Edge', 'GTX'])} ${pick(rng, ['5W-30', '10W-40', '5W-40'])} ${pick(rng, [1, 4, 5])} L Motor Yağı` },
  { name: 'Antifriz', products: 18, brands: ['Castrol', 'Valeo'], weight: 4, price: [250, 900], quantity: [2, 12],
    season: { 10: 1.4, 11: 1.8, 12: 2.0, 1: 1.8, 2: 1.3, 5: 0.6, 6: 0.6, 7: 0.6, 8: 0.6 },
    variants: (rng, brand) => `${brand} ${pick(rng, ['Konsantre', 'Hazır Karışım'])} ${pick(rng, ['Kırmızı', 'Yeşil', 'Mavi'])} Antifriz ${pick(rng, [1, 3, 5])} L` },
];

const RETURN_REASONS = ['Hatalı ürün', 'Yanlış sipariş', 'Uyumsuz parça', 'Hasarlı teslimat'];
const WAREHOUSE = 'Merkez Depo - Gebze';

/** Planted insight parameters (also used by the checks). */
export const PLANTED = {
  izmirDeclineDealers: 3,
  izmirDeclineFactor: 0.56,
  izmirDeclineFrom: '2026-09',
  batteryWinterGrowth: 1.18,
  ankaraBrandShiftFrom: '2026-06',
  filterStockoutMonth: '2026-03',
  filterStockoutLostShare: 0.65,
  creditRatios: [0.94, 0.97],
} as const;

interface Dealer {
  id: string;
  name: string;
  city: string;
  region: string;
  creditLimit: number;
  activity: number;
  discount: number;
  izmirDecline: boolean;
}

interface Product {
  id: string;
  sku: string;
  name: string;
  brand: string;
  category: Category;
  price: number;
  cost: number;
  popularity: number;
}

function makeDealers(rng: Rng): { dealers: Dealer[]; rows: Row[] } {
  const names = new Set<string>();
  const dealers: Dealer[] = [];
  const rows: Row[] = [];
  let index = 0;
  for (const { city, region, dealers: count } of CITIES) {
    for (let i = 0; i < count; i += 1) {
      index += 1;
      const id = `D${String(index).padStart(3, '0')}`;
      const name = unique(names, () => `${pick(rng, SURNAMES)} ${pick(rng, DEALER_SUFFIXES)}`);
      const izmirDecline = city === 'İzmir' && i < PLANTED.izmirDeclineDealers;
      const dealer: Dealer = {
        id, name, city, region,
        creditLimit: int(rng, 5, 30) * 50_000,
        activity: izmirDecline ? between(rng, 1.2, 1.4) : between(rng, 0.8, 1.4),
        discount: pick(rng, [0, 3, 5, 8, 10]),
        izmirDecline,
      };
      dealers.push(dealer);
      rows.push({
        dealer_id: id,
        dealer_name: name,
        city,
        region,
        opened_on: isoDate(addDays(parseDate('2008-01-01'), int(rng, 0, 5400))),
        credit_limit: dealer.creditLimit,
        discount_pct: dealer.discount,
        tax_number: digits(rng, 10),
        contact_name: personName(rng),
        contact_phone: mobilePhone(rng),
      });
    }
  }
  return { dealers, rows };
}

function makeProducts(rng: Rng): Product[] {
  const products: Product[] = [];
  const names = new Set<string>();
  let index = 0;
  for (const category of CATEGORIES) {
    for (let i = 0; i < category.products; i += 1) {
      index += 1;
      const brand = category.brands[i % category.brands.length] ?? category.brands[0] ?? '';
      const name = unique(names, () => category.variants(rng, brand));
      const price = round2(Math.round(between(rng, category.price[0], category.price[1]) / 5) * 5);
      products.push({
        id: `P${String(index).padStart(4, '0')}`,
        sku: `NP-${category.name.slice(0, 3).toLocaleUpperCase('tr-TR')}-${String(index).padStart(4, '0')}`,
        name,
        brand,
        category,
        price,
        cost: round2(price * between(rng, 0.62, 0.78)),
        popularity: between(rng, 0.5, 1.5),
      });
    }
  }
  return products;
}

function categoryMultiplier(category: Category, month: Date): number {
  let multiplier = category.season?.[monthNumber(month)] ?? 1;
  // Winter 2025-26 battery demand is stronger than winter 2024-25.
  if (category.name === 'Akü' && monthKey(month) >= '2025-11' && monthKey(month) <= '2026-02') {
    multiplier *= PLANTED.batteryWinterGrowth;
  }
  return multiplier;
}

function brandWeight(product: Product, dealer: Dealer, month: Date): number {
  if (product.category.name !== 'Fren Balatası') return product.popularity;
  const shifted = dealer.city === 'Ankara' && monthKey(month) >= PLANTED.ankaraBrandShiftFrom;
  const share: Record<string, number> = dealer.city === 'Ankara'
    ? (shifted ? { Brembo: 0.22, TRW: 0.58, Bosch: 0.2 } : { Brembo: 0.58, TRW: 0.22, Bosch: 0.2 })
    : { Brembo: 0.45, TRW: 0.3, Bosch: 0.25 };
  return (share[product.brand] ?? 0.1) * product.popularity;
}

export function generateNekoParts(): Dataset {
  const rng = createRng(NEKO_PARTS_SEED);
  const { dealers, rows: dealerRows } = makeDealers(rng);
  const products = makeProducts(rng);
  const byCategory = new Map(CATEGORIES.map((c) => [c.name, products.filter((p) => p.category === c)]));
  const totalWeight = CATEGORIES.reduce((sum, c) => sum + c.weight, 0);

  const orderLines: Row[] = [];
  const returns: Row[] = [];
  const lostDemand: Row[] = [];
  let orderSeq = 0;
  let lineSeq = 0;

  const months = monthStarts(PERIOD.from, MONTHS);
  months.forEach((month, monthIndex) => {
    const volume = CATEGORIES.reduce((sum, c) => sum + c.weight * categoryMultiplier(c, month), 0) / totalWeight;
    const trend = 1 + 0.06 * (monthIndex / 12);
    const workdays = daysInMonth(month).filter((d) => weekday(d) !== 0);
    for (const dealer of dealers) {
      const decline = dealer.izmirDecline && monthKey(month) >= PLANTED.izmirDeclineFrom ? PLANTED.izmirDeclineFactor : 1;
      const orders = Math.round(10 * dealer.activity * volume * trend * decline * between(rng, 0.92, 1.08));
      for (let o = 0; o < orders; o += 1) {
        orderSeq += 1;
        const orderId = `SO-${String(orderSeq).padStart(6, '0')}`;
        const date = pick(rng, workdays);
        const lines = int(rng, 2, 4);
        for (let l = 0; l < lines; l += 1) {
          const category = weightedPick(rng, CATEGORIES, (c) => c.weight * categoryMultiplier(c, month));
          const product = weightedPick(rng, byCategory.get(category.name) ?? [], (p) => brandWeight(p, dealer, month));
          // Dealers order by value: many cheap parts or a few expensive ones.
          const quantity = Math.min(category.quantity[1], Math.max(category.quantity[0],
            Math.round(between(rng, 1200, 4000) / product.price)));
          const isFilter = FILTER_CATEGORIES.includes(category.name);
          const stockout = isFilter && monthKey(month) === PLANTED.filterStockoutMonth && rng() < PLANTED.filterStockoutLostShare;
          if (stockout || rng() < 0.012) {
            lostDemand.push({
              request_date: isoDate(date),
              dealer_id: dealer.id,
              product_id: product.id,
              requested_quantity: quantity,
              reason: stockout || rng() < 0.6 ? 'Stok yok' : 'Tedarik gecikmesi',
            });
            continue;
          }
          lineSeq += 1;
          const net = round2(quantity * product.price * (1 - dealer.discount / 100));
          const lineId = `SL-${String(lineSeq).padStart(7, '0')}`;
          orderLines.push({
            order_line_id: lineId,
            order_id: orderId,
            order_date: isoDate(date),
            dealer_id: dealer.id,
            product_id: product.id,
            quantity,
            unit_price: product.price,
            discount_pct: dealer.discount,
            net_amount: net,
          });
          if (rng() < 0.025) {
            const returned = int(rng, 1, quantity);
            returns.push({
              return_id: `RT-${String(returns.length + 1).padStart(5, '0')}`,
              order_line_id: lineId,
              return_date: isoDate(addDays(date, int(rng, 3, 30))),
              dealer_id: dealer.id,
              product_id: product.id,
              quantity: returned,
              reason: pick(rng, RETURN_REASONS),
              refund_amount: round2(returned * product.price * (1 - dealer.discount / 100)),
            });
          }
        }
      }
    }
  });

  orderLines.sort((a, b) => String(a.order_date).localeCompare(String(b.order_date)) || String(a.order_line_id).localeCompare(String(b.order_line_id)));
  lostDemand.sort((a, b) => String(a.request_date).localeCompare(String(b.request_date)));
  returns.sort((a, b) => String(a.return_date).localeCompare(String(b.return_date)));

  // Stock snapshots on the 1st and 15th of every month.
  const stock: Row[] = [];
  for (const month of months) {
    for (const day of [1, 15]) {
      const date = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), day));
      const key = monthKey(date);
      for (const product of products) {
        const reorderPoint = Math.round(product.category.quantity[1] * 6 * product.popularity);
        let onHand = Math.round(reorderPoint * between(rng, 1.4, 3.2));
        if (FILTER_CATEGORIES.includes(product.category.name)) {
          if (key === '2026-02' && day === 15) onHand = Math.round(reorderPoint * between(rng, 0.2, 0.5));
          if (key === PLANTED.filterStockoutMonth) onHand = int(rng, 0, 2);
          if (key === '2026-04' && day === 1) onHand = Math.round(reorderPoint * between(rng, 0.4, 0.8));
        }
        stock.push({
          snapshot_date: isoDate(date),
          warehouse: WAREHOUSE,
          product_id: product.id,
          on_hand_qty: onHand,
          reserved_qty: Math.min(onHand, int(rng, 0, Math.round(reorderPoint * 0.3))),
          reorder_point: reorderPoint,
        });
      }
    }
  }

  // Dealer balances at period end; two dealers close to their credit limit.
  const nearLimit = new Set([dealers[5]?.id, dealers[41]?.id]);
  let nearIndex = 0;
  const balances: Row[] = dealers.map((dealer) => {
    const ratio = nearLimit.has(dealer.id)
      ? (PLANTED.creditRatios[nearIndex++] ?? 0.95)
      : between(rng, 0.12, 0.72);
    const outstanding = round2(dealer.creditLimit * ratio);
    return {
      dealer_id: dealer.id,
      as_of_date: PERIOD.to,
      outstanding_balance: outstanding,
      overdue_amount: round2(outstanding * between(rng, 0, nearLimit.has(dealer.id) ? 0.35 : 0.15)),
    };
  });

  const productRows: Row[] = products.map((p) => ({
    product_id: p.id,
    sku: p.sku,
    product_name: p.name,
    brand: p.brand,
    category: p.category.name,
    unit_price: p.price,
    unit_cost: p.cost,
  }));

  const tables: TableOutput[] = [
    {
      name: 'dealers', description: 'Bayiler (müşteriler)', rows: dealerRows,
      columns: [
        { name: 'dealer_id', description: 'Bayi kodu' },
        { name: 'dealer_name', description: 'Bayi adı' },
        { name: 'city', description: 'Şehir' },
        { name: 'region', description: 'Bölge' },
        { name: 'opened_on', description: 'Bayilik başlangıç tarihi' },
        { name: 'credit_limit', description: 'Kredi limiti (TL)' },
        { name: 'discount_pct', description: 'Bayiye özel iskonto (%)' },
        { name: 'tax_number', description: 'Vergi numarası', sensitive: true },
        { name: 'contact_name', description: 'Yetkili kişi', sensitive: true },
        { name: 'contact_phone', description: 'Yetkili telefonu', sensitive: true },
      ],
    },
    {
      name: 'products', description: 'Ürün kataloğu', rows: productRows,
      columns: [
        { name: 'product_id', description: 'Ürün kodu' },
        { name: 'sku', description: 'Stok kodu' },
        { name: 'product_name', description: 'Ürün adı' },
        { name: 'brand', description: 'Marka' },
        { name: 'category', description: 'Ürün grubu' },
        { name: 'unit_price', description: 'Liste fiyatı (TL, KDV hariç)' },
        { name: 'unit_cost', description: 'Birim maliyet (TL)', sensitive: true },
      ],
    },
    {
      name: 'order_lines', description: 'Sipariş satırları (satışlar)', rows: orderLines,
      columns: [
        { name: 'order_line_id', description: 'Sipariş satırı kodu' },
        { name: 'order_id', description: 'Sipariş kodu' },
        { name: 'order_date', description: 'Sipariş tarihi' },
        { name: 'dealer_id', description: 'Bayi kodu' },
        { name: 'product_id', description: 'Ürün kodu' },
        { name: 'quantity', description: 'Adet' },
        { name: 'unit_price', description: 'Birim fiyat (TL, KDV hariç)' },
        { name: 'discount_pct', description: 'İskonto (%)' },
        { name: 'net_amount', description: 'Net satış tutarı (TL, KDV hariç, iskonto sonrası)' },
      ],
    },
    {
      name: 'returns', description: 'İadeler', rows: returns,
      columns: [
        { name: 'return_id', description: 'İade kodu' },
        { name: 'order_line_id', description: 'İlgili sipariş satırı' },
        { name: 'return_date', description: 'İade tarihi' },
        { name: 'dealer_id', description: 'Bayi kodu' },
        { name: 'product_id', description: 'Ürün kodu' },
        { name: 'quantity', description: 'İade adedi' },
        { name: 'reason', description: 'İade nedeni' },
        { name: 'refund_amount', description: 'İade tutarı (TL)' },
      ],
    },
    {
      name: 'lost_demand', description: 'Karşılanamayan talepler (kaçan satış)', rows: lostDemand,
      columns: [
        { name: 'request_date', description: 'Talep tarihi' },
        { name: 'dealer_id', description: 'Bayi kodu' },
        { name: 'product_id', description: 'Ürün kodu' },
        { name: 'requested_quantity', description: 'Talep edilen adet' },
        { name: 'reason', description: 'Karşılanamama nedeni' },
      ],
    },
    {
      name: 'stock_snapshots', description: 'Depo stok görüntüleri (ayın 1’i ve 15’i)', rows: stock,
      columns: [
        { name: 'snapshot_date', description: 'Sayım tarihi' },
        { name: 'warehouse', description: 'Depo' },
        { name: 'product_id', description: 'Ürün kodu' },
        { name: 'on_hand_qty', description: 'Eldeki stok adedi' },
        { name: 'reserved_qty', description: 'Rezerve adet' },
        { name: 'reorder_point', description: 'Yeniden sipariş noktası' },
      ],
    },
    {
      name: 'dealer_balances', description: 'Bayi cari bakiyeleri (dönem sonu)', rows: balances,
      columns: [
        { name: 'dealer_id', description: 'Bayi kodu' },
        { name: 'as_of_date', description: 'Bakiye tarihi' },
        { name: 'outstanding_balance', description: 'Açık bakiye (TL)' },
        { name: 'overdue_amount', description: 'Vadesi geçmiş tutar (TL)' },
      ],
    },
  ];

  return {
    slug: 'neko_parts',
    title: 'Neko Parts — otomotiv yedek parça dağıtımı',
    description: '8 şehirde 60 bayiye yedek parça satan bir distribütör. 24 aylık sipariş verisi, stok, iade, kaçan talep ve cari bakiyeler.',
    period: PERIOD,
    tables,
    insights: [
      {
        id: 'np-battery-winter',
        title: 'Akü satışları kışın sıçrıyor',
        detail: 'Aralık–Şubat akü adetleri yaz aylarının 3 katından fazla; 2025-26 kışı bir önceki kışa göre yaklaşık %20–25 daha güçlü.',
        question: 'Kışın akü satışları geçen yıla göre nasıl?',
      },
      {
        id: 'np-izmir-decline',
        title: 'İzmir’de 3 bayi son çeyrekte ~%35 düştü',
        detail: 'Eylül–Kasım 2026’da üç İzmir bayisinin net satışı Haziran–Ağustos’a göre %30–45 geriledi; diğer bayiler mevsimsel olarak büyüdü.',
        question: 'Son üç ayda satışı en çok düşen 10 bayiyi şehirleriyle göster, düşüşün hangi ürün gruplarından geldiğini de ekle.',
      },
      {
        id: 'np-ankara-brake-brand',
        title: 'Ankara’da fren balatasında marka kayması',
        detail: 'Haziran 2026’dan itibaren Ankara’da fren balatası satışında Brembo payı ~%59’dan ~%27’ye düştü, TRW yükseldi. Diğer şehirlerde değişim yok.',
        question: 'Ankara’da fren balatası satışlarının marka dağılımı aylara göre nasıl değişti?',
      },
      {
        id: 'np-credit-limit',
        title: 'İki bayi kredi limitine dayandı',
        detail: 'Dönem sonunda iki bayinin açık bakiyesi kredi limitinin %94 ve %97’si.',
        question: 'Kredi limitine en çok yaklaşan bayiler hangileri?',
      },
      {
        id: 'np-filter-stockout',
        title: 'Mart 2026’da filtre stoksuzluğu kaçan satışa yol açtı',
        detail: 'Mart 2026’da filtre ürünlerinin stoku sıfıra yakın; aynı ay filtre kategorilerinde karşılanamayan talep diğer ayların 10 katından fazla.',
        question: 'Mart ayında hangi ürün gruplarında stok yüzünden satış kaçırdık?',
      },
    ],
  };
}
