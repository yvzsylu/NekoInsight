/**
 * Fresh Foods: food wholesaler supplying 80 stores of five chains, 12 months of sales
 * (2025-12 … 2026-11) and waste records. Proves the product is not automotive-only.
 */
import type { Row } from './csv.ts';
import { addDays, daysInMonth, isoDate, monthKey, monthNumber, monthStarts, parseDate, weekday } from './dates.ts';
import { mobilePhone, personName, unique } from './names.ts';
import { between, createRng, int, pick, poisson, round2, weightedPick, type Rng } from './random.ts';
import type { Dataset, TableOutput } from './types.ts';

export const FRESH_FOODS_SEED = 20261210;
export const PERIOD = { from: '2025-12-01', to: '2026-11-30' } as const;
const MONTHS = 12;

const REGIONS = [
  { region: 'Marmara', cities: { İstanbul: ['Kadıköy', 'Beşiktaş', 'Ümraniye', 'Bakırköy', 'Ataşehir', 'Esenyurt'], Bursa: ['Nilüfer', 'Osmangazi'], Kocaeli: ['İzmit', 'Gebze'] }, stores: 22 },
  { region: 'Ege', cities: { İzmir: ['Bornova', 'Karşıyaka', 'Buca', 'Konak', 'Çiğli'], Aydın: ['Efeler', 'Kuşadası'], Manisa: ['Yunusemre', 'Akhisar'], Denizli: ['Merkezefendi', 'Pamukkale'] }, stores: 18 },
  { region: 'İç Anadolu', cities: { Ankara: ['Çankaya', 'Keçiören', 'Yenimahalle', 'Etimesgut'], Eskişehir: ['Tepebaşı', 'Odunpazarı'], Konya: ['Selçuklu', 'Meram'] }, stores: 16 },
  { region: 'Akdeniz', cities: { Antalya: ['Muratpaşa', 'Konyaaltı', 'Kepez'], Mersin: ['Yenişehir', 'Mezitli'] }, stores: 12 },
  { region: 'Karadeniz', cities: { Samsun: ['Atakum', 'İlkadım'], Trabzon: ['Ortahisar', 'Akçaabat'] }, stores: 12 },
] as const;

/** `Ege Taze` operates only in the Ege region and drives that region's growth. */
const GROWTH_CHAIN = 'Ege Taze';
const NATIONAL_CHAINS = ['Anadolu Market', 'Yeşil Sepet', 'Kent Gross', 'Bereket Market'];
const EGE_TAZE_STORES = 7;

interface Category {
  name: string;
  products: number;
  brand: string;
  price: [number, number];
  shelfLife: [number, number];
  weight: number;
  /** Relative waste propensity. */
  waste: number;
  season?: Partial<Record<number, number>>;
  items: string[];
}

const CATEGORIES: Category[] = [
  { name: 'Süt Ürünleri', products: 45, brand: 'Yayla Süt', price: [28, 180], shelfLife: [5, 21], weight: 16, waste: 3,
    items: ['Tam Yağlı Süt', 'Yarım Yağlı Süt', 'Laktozsuz Süt', 'Süzme Yoğurt', 'Tam Yağlı Yoğurt', 'Ayran', 'Kefir', 'Tereyağı', 'Kaymak', 'Labne'] },
  { name: 'Peynir', products: 20, brand: 'Köy Sofrası', price: [120, 650], shelfLife: [20, 90], weight: 9, waste: 1.2,
    items: ['Beyaz Peynir', 'Kaşar Peyniri', 'Tulum Peyniri', 'Lor Peyniri', 'Hellim', 'Örgü Peyniri'] },
  { name: 'Meyve', products: 25, brand: 'Ege Bahçe', price: [35, 160], shelfLife: [4, 14], weight: 11, waste: 2,
    season: { 6: 1.4, 7: 1.5, 8: 1.4, 12: 0.8, 1: 0.8, 2: 0.8 },
    items: ['Elma', 'Portakal', 'Mandalina', 'Muz', 'Çilek', 'Kiraz', 'Karpuz', 'Şeftali', 'Üzüm', 'Armut'] },
  { name: 'Sebze', products: 30, brand: 'Ege Bahçe', price: [20, 120], shelfLife: [4, 14], weight: 12, waste: 2,
    items: ['Domates', 'Salatalık', 'Biber', 'Patlıcan', 'Patates', 'Soğan', 'Havuç', 'Ispanak', 'Marul', 'Kabak'] },
  { name: 'Et Ürünleri', products: 20, brand: 'Bereket Et', price: [380, 1200], shelfLife: [5, 30], weight: 7, waste: 1,
    items: ['Dana Kıyma', 'Kuşbaşı', 'Sucuk', 'Pastırma', 'Köfte', 'Kavurma'] },
  { name: 'Tavuk', products: 15, brand: 'Doğa Tavuk', price: [140, 420], shelfLife: [5, 12], weight: 7, waste: 1,
    items: ['Bütün Piliç', 'Tavuk Göğsü', 'Tavuk But', 'Kanat', 'Tavuk Şiş'] },
  { name: 'Unlu Mamul', products: 20, brand: 'Anadolu Fırın', price: [15, 140], shelfLife: [2, 10], weight: 9, waste: 2,
    items: ['Ekmek', 'Tam Buğday Ekmeği', 'Simit', 'Poğaça', 'Kurabiye', 'Bazlama'] },
  { name: 'İçecek', products: 30, brand: 'Serin Su', price: [12, 95], shelfLife: [120, 365], weight: 12, waste: 0.2,
    season: { 6: 1.5, 7: 1.7, 8: 1.6, 12: 0.8, 1: 0.8, 2: 0.8 },
    items: ['Su', 'Maden Suyu', 'Meyve Suyu', 'Gazoz', 'Soğuk Çay', 'Limonata'] },
  { name: 'Kuru Gıda', products: 30, brand: 'Gümüş Kuru Gıda', price: [30, 220], shelfLife: [180, 720], weight: 10, waste: 0.1,
    items: ['Pirinç', 'Bulgur', 'Mercimek', 'Nohut', 'Makarna', 'Un', 'Toz Şeker', 'Çay'] },
  { name: 'Dondurulmuş', products: 15, brand: 'Buzdağı', price: [60, 300], shelfLife: [90, 365], weight: 5, waste: 0.3,
    season: { 6: 1.3, 7: 1.4, 8: 1.3 },
    items: ['Dondurma', 'Dondurulmuş Bezelye', 'Dondurulmuş Pizza', 'Mantı', 'Patates Kızartması'] },
];

const SIZES = ['500 g', '1 kg', '2 kg', '1 L', '2 L', '750 g', '250 g', '5 kg'];
const WASTE_REASONS = ['Son kullanma tarihi geçti', 'Bozulma', 'Hasarlı ambalaj', 'Soğuk zincir kırılması'];
const WEEKDAY_FACTOR = [1.35, 0.85, 0.85, 0.85, 0.9, 1.1, 1.45];
const WASTE_PER_STORE_WEEK = 1.1;
const WASTE_TOTAL = CATEGORIES.reduce((total, c) => total + c.waste, 0);

export const PLANTED = {
  dairySummerWaste: 2.6,
  egeTazeGrowth: 0.8,
  growthChain: GROWTH_CHAIN,
  weekendFactor: (WEEKDAY_FACTOR[0]! + WEEKDAY_FACTOR[6]!) / 2,
} as const;

interface Store {
  id: string;
  chain: string;
  region: string;
  activity: number;
}

interface Product {
  id: string;
  category: Category;
  price: number;
  cost: number;
}

function makeStores(rng: Rng): { stores: Store[]; rows: Row[] } {
  const stores: Store[] = [];
  const rows: Row[] = [];
  const names = new Set<string>();
  for (const { region, cities, stores: count } of REGIONS) {
    const cityEntries = Object.entries(cities) as [string, readonly string[]][];
    for (let i = 0; i < count; i += 1) {
      const chain = region === 'Ege' && i < EGE_TAZE_STORES ? GROWTH_CHAIN : NATIONAL_CHAINS[i % NATIONAL_CHAINS.length] ?? 'Anadolu Market';
      const [city, districts] = cityEntries[i % cityEntries.length] ?? cityEntries[0]!;
      const base = `${chain} ${city} ${pick(rng, districts)}`;
      let name = base;
      for (let n = 2; names.has(name); n += 1) name = `${base} ${n}`;
      names.add(name);
      const id = `S${String(stores.length + 1).padStart(3, '0')}`;
      stores.push({ id, chain, region, activity: between(rng, 0.7, 1.3) });
      rows.push({
        store_id: id,
        store_name: name,
        chain,
        city,
        region,
        store_size: pick(rng, ['Küçük', 'Orta', 'Orta', 'Büyük']),
        opened_on: isoDate(addDays(parseDate('2012-01-01'), int(rng, 0, 4500))),
        manager_name: personName(rng),
        manager_phone: mobilePhone(rng),
      });
    }
  }
  return { stores, rows };
}

function makeProducts(rng: Rng): { products: Product[]; rows: Row[] } {
  const products: Product[] = [];
  const rows: Row[] = [];
  const names = new Set<string>();
  for (const category of CATEGORIES) {
    for (let i = 0; i < category.products; i += 1) {
      const id = `F${String(products.length + 1).padStart(4, '0')}`;
      const name = unique(names, () => `${category.brand} ${pick(rng, category.items)} ${pick(rng, SIZES)}`);
      const price = round2(between(rng, category.price[0], category.price[1]));
      const cost = round2(price * between(rng, 0.58, 0.8));
      products.push({ id, category, price, cost });
      rows.push({
        product_id: id,
        product_name: name,
        category: category.name,
        brand: category.brand,
        unit_price: price,
        unit_cost: cost,
        shelf_life_days: int(rng, category.shelfLife[0], category.shelfLife[1]),
      });
    }
  }
  return { products, rows };
}

export function generateFreshFoods(): Dataset {
  const rng = createRng(FRESH_FOODS_SEED);
  const { stores, rows: storeRows } = makeStores(rng);
  const { products, rows: productRows } = makeProducts(rng);
  const byCategory = new Map(CATEGORIES.map((c) => [c.name, products.filter((p) => p.category === c)]));

  const sales: Row[] = [];
  const waste: Row[] = [];
  const months = monthStarts(PERIOD.from, MONTHS);
  months.forEach((month, monthIndex) => {
    const season = (c: Category) => c.season?.[monthNumber(month)] ?? 1;
    for (const store of stores) {
      const growth = store.chain === GROWTH_CHAIN ? 1 + PLANTED.egeTazeGrowth * (monthIndex / (MONTHS - 1)) : 1;
      for (const day of daysInMonth(month)) {
        const lines = poisson(rng, 1.0 * store.activity * growth * (WEEKDAY_FACTOR[weekday(day)] ?? 1));
        for (let l = 0; l < lines; l += 1) {
          const category = weightedPick(rng, CATEGORIES, (c) => c.weight * season(c));
          const product = pick(rng, byCategory.get(category.name) ?? []);
          const quantity = Math.min(60, Math.max(1, Math.round(between(rng, 600, 2400) / product.price)));
          sales.push({
            sale_id: `FS-${String(sales.length + 1).padStart(6, '0')}`,
            sale_date: isoDate(day),
            store_id: store.id,
            product_id: product.id,
            quantity,
            unit_price: product.price,
            net_amount: round2(quantity * product.price),
          });
        }
      }
      // Waste: weekly records per store and category; dairy much higher in summer.
      const summer = [6, 7, 8].includes(monthNumber(month));
      for (const day of daysInMonth(month).filter((d) => weekday(d) === 1)) {
        for (const category of CATEGORIES) {
          const summerFactor = !summer ? 1 : category.name === 'Süt Ürünleri' ? PLANTED.dairySummerWaste : category.name === 'Peynir' ? 1.5 : 1;
          const records = poisson(rng, WASTE_PER_STORE_WEEK * (category.waste / WASTE_TOTAL) * summerFactor);
          for (let r = 0; r < records; r += 1) {
            const product = pick(rng, byCategory.get(category.name) ?? []);
            const quantity = int(rng, 1, 12);
            waste.push({
              waste_id: `FW-${String(waste.length + 1).padStart(5, '0')}`,
              waste_date: isoDate(addDays(day, int(rng, 0, 5))),
              store_id: store.id,
              product_id: product.id,
              quantity,
              reason: pick(rng, WASTE_REASONS),
              cost_amount: round2(quantity * product.cost),
            });
          }
        }
      }
    }
  });

  sales.sort((a, b) => String(a.sale_date).localeCompare(String(b.sale_date)) || String(a.sale_id).localeCompare(String(b.sale_id)));
  waste.sort((a, b) => String(a.waste_date).localeCompare(String(b.waste_date)) || String(a.waste_id).localeCompare(String(b.waste_id)));

  const tables: TableOutput[] = [
    {
      name: 'stores', description: 'Müşteri mağazalar', rows: storeRows,
      columns: [
        { name: 'store_id', description: 'Mağaza kodu' },
        { name: 'store_name', description: 'Mağaza adı' },
        { name: 'chain', description: 'Zincir' },
        { name: 'city', description: 'Şehir' },
        { name: 'region', description: 'Bölge' },
        { name: 'store_size', description: 'Mağaza büyüklüğü' },
        { name: 'opened_on', description: 'Açılış tarihi' },
        { name: 'manager_name', description: 'Mağaza müdürü', sensitive: true },
        { name: 'manager_phone', description: 'Müdür telefonu', sensitive: true },
      ],
    },
    {
      name: 'products', description: 'Ürün kataloğu', rows: productRows,
      columns: [
        { name: 'product_id', description: 'Ürün kodu' },
        { name: 'product_name', description: 'Ürün adı' },
        { name: 'category', description: 'Kategori' },
        { name: 'brand', description: 'Marka' },
        { name: 'unit_price', description: 'Satış fiyatı (TL, KDV hariç)' },
        { name: 'unit_cost', description: 'Birim maliyet (TL)', sensitive: true },
        { name: 'shelf_life_days', description: 'Raf ömrü (gün)' },
      ],
    },
    {
      name: 'sales', description: 'Satış satırları', rows: sales,
      columns: [
        { name: 'sale_id', description: 'Satış kodu' },
        { name: 'sale_date', description: 'Satış tarihi' },
        { name: 'store_id', description: 'Mağaza kodu' },
        { name: 'product_id', description: 'Ürün kodu' },
        { name: 'quantity', description: 'Miktar' },
        { name: 'unit_price', description: 'Birim fiyat (TL, KDV hariç)' },
        { name: 'net_amount', description: 'Net satış tutarı (TL, KDV hariç)' },
      ],
    },
    {
      name: 'waste', description: 'Fire kayıtları', rows: waste,
      columns: [
        { name: 'waste_id', description: 'Fire kaydı kodu' },
        { name: 'waste_date', description: 'Fire tarihi' },
        { name: 'store_id', description: 'Mağaza kodu' },
        { name: 'product_id', description: 'Ürün kodu' },
        { name: 'quantity', description: 'Fire miktarı' },
        { name: 'reason', description: 'Fire nedeni' },
        { name: 'cost_amount', description: 'Fire maliyeti (TL)' },
      ],
    },
  ];

  return {
    slug: 'fresh_foods',
    title: 'Fresh Foods — gıda toptan satış',
    description: '5 zincirin 80 mağazasına gıda tedarik eden bir toptancı. 12 aylık satış ve fire verisi.',
    period: PERIOD,
    tables,
    insights: [
      {
        id: 'ff-dairy-summer-waste',
        title: 'Süt ürünlerinde yaz firesi yüksek',
        detail: 'Haziran–Ağustos’ta süt ürünleri fire maliyeti kış aylarının 2 katından fazla.',
        question: 'Süt ürünlerinde fire maliyeti aylara göre nasıl değişiyor?',
      },
      {
        id: 'ff-ege-chain-growth',
        title: 'Ege’deki büyümeyi tek bir zincir sürüklüyor',
        detail: 'Ege bölgesinin satış artışının neredeyse tamamı Ege Taze mağazalarından geliyor; bölgedeki diğer zincirler yatay.',
        question: 'Ege bölgesinde son 6 ayda satışlar neden arttı, hangi zincir büyüdü?',
      },
      {
        id: 'ff-weekend-pattern',
        title: 'Hafta sonu satışları belirgin yüksek',
        detail: 'Cumartesi ve pazar günleri ortalama günlük satış hafta içine göre %40’tan fazla yüksek.',
        question: 'Haftanın günlerine göre ortalama satışlar nasıl?',
      },
    ],
  };
}
