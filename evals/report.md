# NL→SQL eval report

Run 2026-12-09T01:32:19.643Z · provider `gemini` · 40 questions · 143.2 s wall time

**Accuracy: 36/40 (90.0%)**

A question passes when one block of the generated report returns the same result set as the expected SQL
(execution accuracy: column names ignored, numbers within 0.5 %, order checked for rankings).

| Project | Passed | Accuracy |
| --- | ---: | ---: |
| Neko Parts | 18/20 | 90.0% |
| Fresh Foods | 18/20 | 90.0% |

| Difficulty | Passed | Accuracy |
| --- | ---: | ---: |
| easy | 14/14 | 100.0% |
| medium | 15/16 | 93.8% |
| hard | 7/10 | 70.0% |

Latency: planning median 1.8 s, p90 4.7 s; whole question median 1.8 s, p90 4.8 s.
Tokens: 107,686 in total.
Model calls: `gemini-3.5-flash-lite` × 41. Retried after an unavailable model: 2.

## Questions

| Id | Difficulty | Question | Result | Block | Repairs | Plan | Total |
| --- | --- | --- | --- | --- | ---: | ---: | ---: |
| np01 | easy | 2026 yılında toplam net satışımız ne kadar? | pass | toplam_net_satis_2026 | 0 | 2.1 s | 2.1 s |
| np02 | easy | Şehirlere göre kaç bayimiz var? | pass | sehire_gore_bayiler | 0 | 1.6 s | 1.6 s |
| np03 | easy | Her ürün grubunda kaç ürün var? | pass | urun_grubu_dagilimi_chart | 0 | 1.5 s | 1.5 s |
| np04 | easy | 2026'da en çok net satış yapan 10 bayi hangileri? | pass | top_10_dealers_sales_2026 | 0 | 1.5 s | 1.6 s |
| np05 | medium | Geçen ay ürün gruplarına göre net satışlar nasıldı? | **fail** (top_product_categories_chart: no generated column matches: net; category_sales_table: no generated column matches: net) | – | 0 | 2.0 s | 2.0 s |
| np06 | easy | 2026 yılında aylık net satışlar nasıl gitti? | pass | aylik_net_satis_grafik | 0 | 4.7 s | 4.8 s |
| np07 | medium | 2026 net satışlarının bölgelere göre yüzde payı nedir? | pass | bolge_net_satis_pie | 0 | 2.2 s | 2.2 s |
| np08 | easy | İade nedenlerine göre toplam iade adedi ve iade tutarı nedir? | pass | iade_nedenleri_tablo | 0 | 1.5 s | 1.5 s |
| np09 | medium | Ürün gruplarına göre iade oranı nedir (iade adedi / satış adedi, yüzde olarak)? | pass | return_rate_by_category | 0 | 3.4 s | 3.4 s |
| np10 | medium | Kredi limitine en çok yaklaşan 5 bayi hangileri? Açık bakiyenin limite oranını yüzde olarak göster. | pass | top_credit_limit_ratio_dealers | 0 | 1.7 s | 1.7 s |
| np11 | easy | Vadesi geçmiş borcu olan kaç bayi var ve toplam vadesi geçmiş tutar ne kadar? | pass | kpi blocks combined | 0 | 1.8 s | 1.8 s |
| np12 | medium | Mart 2026'da stok yokluğu nedeniyle karşılanamayan talep adedi ürün gruplarına göre nedir? | pass | kategoriye_gore_talep_chart | 0 | 2.4 s | 2.4 s |
| np13 | medium | Son stok sayımında ürün gruplarına göre eldeki toplam stok adedi ne kadar? | pass | stock_by_category_chart | 0 | 1.7 s | 1.7 s |
| np14 | hard | Akü satış adetleri 2024-25 kışı (Aralık-Şubat) ile 2025-26 kışında (Aralık-Şubat) ne kadardı? | pass | battery_sales_winter_comparison | 1 | 2.5 s | 3.6 s |
| np15 | hard | 2026'da her şehirde en çok net satış yapan bayi hangisi? | pass | top_dealer_per_city_2026 | 0 | 1.7 s | 1.7 s |
| np16 | hard | 2026'da her ayın net satışı bir önceki aya göre yüzde kaç değişti? Ocak için Aralık 2025 ile karşılaştır. | pass | monthly_sales_growth_chart | 0 | 2.5 s | 2.5 s |
| np17 | medium | Ankara'da 2026'da fren balatası net satışlarının markalara göre dağılımı nedir? | pass | ankara_fren_balatasi_marka_satis | 0 | 2.1 s | 2.2 s |
| np18 | medium | 2026'da sipariş başına ortalama net satış tutarı ne kadar? | pass | ortalama_siparis_tutari_2026 | 0 | 1.8 s | 1.8 s |
| np19 | hard | İzmir bayilerinin Haziran-Ağustos 2026 ve Eylül-Kasım 2026 net satışları ile yüzde değişimi nedir? | **fail** (izmir_sales_periods: row count 2, expected 9; izmir_sales_change_pct: row count 1, expected 9) | – | 0 | 2.5 s | 2.5 s |
| np20 | medium | 2026'da en çok iade tutarı olan ürün grubu hangisi? Ürün gruplarına göre iade tutarlarını göster. | pass | returns_by_category_chart | 0 | 2.0 s | 2.0 s |
| ff01 | easy | Zincirlere göre kaç mağazamız var? | pass | zincirlere_gore_magaza_sayisi | 0 | 1.4 s | 1.4 s |
| ff02 | easy | 2026 yılında toplam net satış ne kadar? | pass | toplam_net_satis_2026 | 0 | 3.5 s | 3.5 s |
| ff03 | easy | Kategorilere göre toplam net satış nedir? | pass | kategorilere_gore_satis_chart | 0 | 1.4 s | 1.4 s |
| ff04 | easy | Net satış tutarına göre en çok satan 10 ürün hangileri? | pass | top_products_table | 0 | 1.3 s | 1.3 s |
| ff05 | medium | Bölgelere göre mağaza sayısı ve toplam net satış nedir? | pass | bolge_bazli_ozet | 0 | 1.9 s | 2.0 s |
| ff06 | easy | Aylık net satış trendi nasıl? | pass | aylik_satis_trend_grafik | 0 | 57.1 s | 57.2 s |
| ff07 | easy | Fire nedenlerine göre toplam fire maliyeti nedir? | pass | fire_maliyeti_tablosu | 0 | 24.8 s | 24.9 s |
| ff08 | medium | Süt ürünlerinde fire maliyeti aylara göre nasıl değişiyor? | pass | aylik_sut_urunleri_fire_maliyeti_grafik | 0 | 31.9 s | 31.9 s |
| ff09 | hard | Kategorilere göre fire maliyetinin net satışa oranı yüzde kaç? | **fail** (kategori_fire_orani_tablosu: no generated column matches: waste_pct) | – | 0 | 1.6 s | 1.7 s |
| ff10 | hard | Haftanın günlerine göre ortalama günlük net satış nasıl? | pass | haftanin_gunleri_satis_grafik | 0 | 1.8 s | 1.8 s |
| ff11 | hard | Ege bölgesinde zincirlere göre Aralık 2025-Mayıs 2026 ve Haziran-Kasım 2026 net satışları nedir? | **fail** (ege_zincir_satis_karsilastirma: row count 10, expected 5) | – | 0 | 1.9 s | 1.9 s |
| ff12 | medium | Mağaza büyüklüğüne göre mağaza başına ortalama net satış nedir? | pass | magaza_basina_satis_tablo | 0 | 1.9 s | 2.0 s |
| ff13 | medium | Fire maliyeti en yüksek 5 mağaza hangileri? | pass | top_waste_stores | 0 | 1.2 s | 1.2 s |
| ff14 | medium | Raf ömrü 7 günden kısa olan ürünlerin toplam net satışı ne kadar? | pass | kisa_raf_omurlu_satis_kpi | 0 | 1.5 s | 1.6 s |
| ff15 | hard | Her zincirin en çok net satış yaptığı kategori hangisi? | pass | zincir_kategori_satis_tablosu | 0 | 1.5 s | 1.5 s |
| ff16 | medium | Kasım 2026'da İstanbul'daki mağazaların net satışı zincirlere göre ne kadar? | pass | istanbul_kasim_2026_zincir_bazli_satis | 0 | 1.8 s | 1.8 s |
| ff17 | easy | Markalara göre ürün sayısı ve ortalama satış fiyatı nedir? | pass | marka_urun_ozeti | 0 | 1.4 s | 1.4 s |
| ff18 | hard | Hafta sonu ve hafta içi ortalama günlük net satış ne kadar? | pass | hafta_ici_sonu_satis_grafik | 0 | 1.5 s | 1.5 s |
| ff19 | hard | Aylık net satışların kümülatif toplamı nasıl ilerledi? | pass | cumulative_sales_chart | 0 | 1.2 s | 1.3 s |
| ff20 | medium | Kategorilere göre satış satırı başına ortalama net tutar nedir? | pass | kategori_ortalama_net_satis | 0 | 1.6 s | 1.6 s |

## Failures

### np05 — Geçen ay ürün gruplarına göre net satışlar nasıldı?

Reason: top_product_categories_chart: no generated column matches: net; category_sales_table: no generated column matches: net

Expected SQL:
```sql
select p.category, round(sum(o.net_amount)::numeric, 2) as net from order_lines o join products p on p.product_id = o.product_id where o.order_date >= date '2026-11-01' and o.order_date < date '2026-12-01' group by p.category
```
Expected (15 rows):
```json
{"category":"Motor Yağı","net":738951.55}
{"category":"Debriyaj Seti","net":529422.55}
{"category":"Triger Seti","net":385532.85}
{"category":"Silecek","net":516246.6}
{"category":"Yağ Filtresi","net":657049.1}
```

Generated block `top_product_categories_chart` (chart, 15 rows): no generated column matches: net
```sql
select t2.category as category, round(sum(t1.net_amount)::numeric, 2) as toplam_net_satis from order_lines t1 join products t2 on t1.product_id = t2.product_id where t1.order_date >= '2026-10-01' and t1.order_date <= '2026-10-31' group by t2.category order by toplam_net_satis desc limit 50
```
```json
{"category":"Motor Yağı","toplam_net_satis":828124.45}
{"category":"Fren Balatası","toplam_net_satis":674948}
{"category":"Yağ Filtresi","toplam_net_satis":584255.85}
{"category":"Debriyaj Seti","toplam_net_satis":547148.75}
{"category":"Hava Filtresi","toplam_net_satis":499047.1}
```

Generated block `category_sales_table` (table, 15 rows): no generated column matches: net
```sql
select t2.category as urun_grubu, sum(t1.quantity) as toplam_adet, round(sum(t1.net_amount)::numeric, 2) as toplam_net_satis from order_lines t1 join products t2 on t1.product_id = t2.product_id where t1.order_date >= '2026-10-01' and t1.order_date <= '2026-10-31' group by t2.category order by toplam_net_satis desc limit 50
```
```json
{"urun_grubu":"Motor Yağı","toplam_adet":540,"toplam_net_satis":828124.45}
{"urun_grubu":"Fren Balatası","toplam_adet":432,"toplam_net_satis":674948}
{"urun_grubu":"Yağ Filtresi","toplam_adet":1588,"toplam_net_satis":584255.85}
{"urun_grubu":"Debriyaj Seti","toplam_adet":69,"toplam_net_satis":547148.75}
{"urun_grubu":"Hava Filtresi","toplam_adet":1045,"toplam_net_satis":499047.1}
```

### np19 — İzmir bayilerinin Haziran-Ağustos 2026 ve Eylül-Kasım 2026 net satışları ile yüzde değişimi nedir?

Reason: izmir_sales_periods: row count 2, expected 9; izmir_sales_change_pct: row count 1, expected 9

Expected SQL:
```sql
select d.dealer_name, round(sum(o.net_amount) filter (where o.order_date >= date '2026-06-01' and o.order_date < date '2026-09-01')::numeric, 2) as summer, round(sum(o.net_amount) filter (where o.order_date >= date '2026-09-01' and o.order_date < date '2026-12-01')::numeric, 2) as autumn, round((100 * (sum(o.net_amount) filter (where o.order_date >= date '2026-09-01' and o.order_date < date '2026-12-01') / sum(o.net_amount) filter (where o.order_date >= date '2026-06-01' and o.order_date < date '2026-09-01') - 1))::numeric, 1) as change_pct from order_lines o join dealers d on d.dealer_id = o.dealer_id where d.city = 'İzmir' group by d.dealer_name
```
Expected (9 rows):
```json
{"dealer_name":"Öztürk Oto Sanayi","summer":357659.2,"autumn":233956,"change_pct":-34.6}
{"dealer_name":"Yıldırım Oto Sanayi","summer":374242.5,"autumn":429709.5,"change_pct":14.8}
{"dealer_name":"Özkan Yedek Parça Ltd. Şti.","summer":336246.2,"autumn":349397.6,"change_pct":3.9}
{"dealer_name":"Turan Yedek Parça Ltd. Şti.","summer":360555,"autumn":243430,"change_pct":-32.5}
{"dealer_name":"Yıldırım Oto Market","summer":293835,"autumn":363835,"change_pct":23.8}
```

Generated block `izmir_sales_periods` (chart, 2 rows): row count 2, expected 9
```sql
select case when order_date >= '2026-06-01' and order_date <= '2026-08-31' then 'Haziran-Ağustos 2026' when order_date >= '2026-09-01' and order_date <= '2026-11-30' then 'Eylül-Kasım 2026' end as donem, round(sum(o.net_amount)::numeric, 2) as net_satis from order_lines o join dealers d on o.dealer_id = d.dealer_id where d.city = 'İzmir' and o.order_date >= '2026-06-01' and o.order_date <= '2026-11-30' group by 1 order by min(o.order_date)
```
```json
{"donem":"Haziran-Ağustos 2026","net_satis":2923580.15}
{"donem":"Eylül-Kasım 2026","net_satis":2804117.35}
```

Generated block `izmir_sales_change_pct` (kpi, 1 rows): row count 1, expected 9
```sql
with p1 as (select sum(o.net_amount) as val from order_lines o join dealers d on o.dealer_id = d.dealer_id where d.city = 'İzmir' and o.order_date >= '2026-06-01' and o.order_date <= '2026-08-31'), p2 as (select sum(o.net_amount) as val from order_lines o join dealers d on o.dealer_id = d.dealer_id where d.city = 'İzmir' and o.order_date >= '2026-09-01' and o.order_date <= '2026-11-30') select round(((p2.val - p1.val) / nullif(p1.val, 0) * 100)::numeric, 2) as yuzde_degisim, round(p1.val::numeric, 2) as onceki_donem from p1, p2
```
```json
{"yuzde_degisim":-4.09,"onceki_donem":2923580.15}
```

### ff09 — Kategorilere göre fire maliyetinin net satışa oranı yüzde kaç?

Reason: kategori_fire_orani_tablosu: no generated column matches: waste_pct

Expected SQL:
```sql
with s as (select p.category, sum(s.net_amount) as net from sales s join products p on p.product_id = s.product_id group by p.category), w as (select p.category, sum(w.cost_amount) as cost from waste w join products p on p.product_id = w.product_id group by p.category) select s.category, round((100 * coalesce(w.cost, 0) / s.net)::numeric, 2) as waste_pct from s left join w on w.category = s.category
```
Expected (10 rows):
```json
{"category":"Süt Ürünleri","waste_pct":9.47}
{"category":"Dondurulmuş","waste_pct":2.86}
{"category":"Meyve","waste_pct":6.51}
{"category":"İçecek","waste_pct":0.35}
{"category":"Et Ürünleri","waste_pct":36.17}
```

Generated block `kategori_fire_orani_tablosu` (table, 10 rows): no generated column matches: waste_pct
```sql
SELECT p.category AS kategori, round(sum(w.cost_amount)::numeric, 2) AS toplam_fire_maliyeti, round(sum(s.net_amount)::numeric, 2) AS toplam_net_satis, round((sum(w.cost_amount) / nullif(sum(s.net_amount), 0) * 100)::numeric, 2) AS fire_orani_yuzde FROM products p LEFT JOIN waste w ON p.product_id = w.product_id LEFT JOIN sales s ON p.product_id = s.product_id GROUP BY p.category ORDER BY fire_orani_yuzde DESC
```
```json
{"kategori":"Et Ürünleri","toplam_fire_maliyeti":133794469.78,"toplam_net_satis":57712981.41,"fire_orani_yuzde":231.83}
{"kategori":"Peynir","toplam_fire_maliyeti":114561128.94,"toplam_net_satis":103572385.14,"fire_orani_yuzde":110.61}
{"kategori":"Tavuk","toplam_fire_maliyeti":63129471.3,"toplam_net_satis":83380726.07,"fire_orani_yuzde":75.71}
{"kategori":"Dondurulmuş","toplam_fire_maliyeti":7725497.65,"toplam_net_satis":17818289.08,"fire_orani_yuzde":43.36}
{"kategori":"Kuru Gıda","toplam_fire_maliyeti":2502417.72,"toplam_net_satis":7585611.04,"fire_orani_yuzde":32.99}
```

### ff11 — Ege bölgesinde zincirlere göre Aralık 2025-Mayıs 2026 ve Haziran-Kasım 2026 net satışları nedir?

Reason: ege_zincir_satis_karsilastirma: row count 10, expected 5

Expected SQL:
```sql
select st.chain, round(sum(s.net_amount) filter (where s.sale_date < date '2026-06-01')::numeric, 2) as first_half, round(sum(s.net_amount) filter (where s.sale_date >= date '2026-06-01')::numeric, 2) as second_half from sales s join stores st on st.store_id = s.store_id where st.region = 'Ege' group by st.chain
```
Expected (5 rows):
```json
{"chain":"Yeşil Sepet","first_half":775645.63,"second_half":806111.64}
{"chain":"Bereket Market","first_half":992731.65,"second_half":1047432.73}
{"chain":"Anadolu Market","first_half":658211.61,"second_half":669703.75}
{"chain":"Ege Taze","first_half":2072239.52,"second_half":3118777.75}
{"chain":"Kent Gross","first_half":553120.79,"second_half":558445.64}
```

Generated block `ege_zincir_satis_karsilastirma` (chart, 10 rows): row count 10, expected 5
```sql
SELECT st.chain AS chain_name, CASE WHEN s.sale_date BETWEEN '2025-12-01' AND '2026-05-31' THEN 'Aralık 2025 - Mayıs 2026' ELSE 'Haziran 2026 - Kasım 2026' END AS donem, round(sum(s.net_amount)::numeric, 2) AS toplam_net_satis FROM sales s JOIN stores st ON s.store_id = st.store_id WHERE st.region = 'Ege' AND s.sale_date BETWEEN '2025-12-01' AND '2026-11-30' GROUP BY st.chain, CASE WHEN s.sale_date BETWEEN '2025-12-01' AND '2026-05-31' THEN 'Aralık 2025 - Mayıs 2026' ELSE 'Haziran 2026 - Kasım 2026' END ORDER BY st.chain, donem
```
```json
{"chain_name":"Anadolu Market","donem":"Aralık 2025 - Mayıs 2026","toplam_net_satis":658211.61}
{"chain_name":"Anadolu Market","donem":"Haziran 2026 - Kasım 2026","toplam_net_satis":669703.75}
{"chain_name":"Bereket Market","donem":"Aralık 2025 - Mayıs 2026","toplam_net_satis":992731.65}
{"chain_name":"Bereket Market","donem":"Haziran 2026 - Kasım 2026","toplam_net_satis":1047432.73}
{"chain_name":"Ege Taze","donem":"Aralık 2025 - Mayıs 2026","toplam_net_satis":2072239.52}
```

