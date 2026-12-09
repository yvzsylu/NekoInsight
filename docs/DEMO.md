# NekoInsight — Demo guide

A 5-minute walkthrough of the product, then ready-to-paste questions for both demo projects. Set up first with [Run it on your machine](../README.md#run-it-on-your-machine) (apps on your machine, live backend) or [local mode](../README.md#developer-setup-full-local-stack). Locally all demo users share the `DEMO_PASSWORD` from `.env.local`; on the cloud demo they use `NekoInsight-Demo-2026`, and the admin steps need local mode.

## Before you start (once)

```bash
make up && make seed && make n8n-import
make console            # http://localhost:3000
make mobile             # iOS Simulator (or make mobile-android)
```

Open these in browser tabs:

- Console: http://localhost:3000
- Mailpit (workflow emails): http://localhost:8025
- n8n: http://localhost:5678

## The 5-minute script

1. **Ask (console, analyst).**
   - Sign in as `analyst@demo.local`. The project is **Neko Parts**. Open **Sor**.
   - Ask:
     > Son üç ayda satışı en çok düşen 10 bayiyi şehirleriyle göster, düşüşün hangi ürün gruplarından geldiğini de ekle.
   - The step timeline runs live: understanding → planning → SQL check → run → analysis.
   - In the report, open **"Yapay zekâ ne yaptı?"** to see the plan, the checked SQL, the assumptions and the duration.
   - The planted insight: three İzmir dealers dropped by about 35%.

2. **Refine.**
   - Type:
     > Sadece İzmir ve Ankara olsun, grafik bar olsun.
   - v2 shows the change summary.
   - Tap a suggestion chip to get v3.
   - Open the version history and **revert to v2**. Nothing is lost; every version stays listed.

3. **Save and schedule.**
   - Save the report, then **Zamanla → Her hafta**.
   - Run WF-01 now: open n8n → *WF-01 Scheduled reports* → **Run now**. Or from the terminal:

     ```bash
     docker exec -u node -e N8N_RUNNERS_BROKER_PORT=5690 nekoinsight-automation-n8n-1 n8n execute --id=nekoWf01Schedule
     ```

     The run only picks up a schedule that is due. For the demo, make it due first:

     ```bash
     docker exec supabase_db_nekoinsight psql -U postgres -c "update report_schedules set next_run_at = now() - interval '1 minute'"
     ```
   - Mailpit shows "Zamanlanmış rapor: …" with KPIs, the summary, a table preview and the CSV attached.

4. **Mobile, by voice.**
   - In the mobile app, sign in as `analyst@demo.local`, tap the microphone on **Sor** and say:
     > Kışın akü satışları geçen yıla göre nasıl?
   - Watch the same live steps.
   - In the report, open the menu → **PDF olarak paylaş**.
   - **Raporlar → Geçmişim** lists what you asked.

5. **Permissions and tenancy.**
   - Sign in as `viewer@demo.local`: the viewer reads and reruns saved reports, but has no **Sor** and no refine. Sensitive columns are hidden.
   - Sign in as `foods@demo.local`: only **Fresh Foods** exists for this user, and Neko Parts can't be reached even by URL.

6. **Audit and alerts (admin).**
   - Sign in as `admin@demo.local` and open **Denetim**. Filter by user or project: every question, SQL run, refinement and export is there.
   - Export a large table (500+ rows) from a report. Within seconds Mailpit receives "Güvenlik uyarısı: Büyük veri dışa aktarımı" (WF-03).
   - Granting someone **project admin** on **Üyeler** triggers the same kind of alert.

7. **The repo.**
   - On GitHub: CI green, the OpenSSF Scorecard badge, and `evals/report.md` (90% execution accuracy on 40 golden questions).
   - Show `docs/SECURITY_MODEL.md` (threats mapped to tests).

## Example questions

Paste these into **Sor** (console) or say them (mobile). Questions marked ★ reveal a planted insight (see [`datasets/README.md`](../datasets/README.md)).

### Neko Parts (`analyst@demo.local`)

1. ★ Son üç ayda satışı en çok düşen 10 bayiyi şehirleriyle göster, düşüşün hangi ürün gruplarından geldiğini de ekle.
2. ★ Kışın akü satışları geçen yıla göre nasıl?
3. ★ Ankara'da fren balatası satışlarının marka dağılımı aylara göre nasıl değişti?
4. ★ Kredi limitine en çok yaklaşan bayiler hangileri? Açık bakiyenin limite oranını yüzde olarak göster.
5. ★ Mart ayında hangi ürün gruplarında stok yüzünden satış kaçırdık?
6. 2026 yılında aylık net satışlar nasıl gitti?
7. Bölgelere göre bu yılki ciro ve sipariş sayısı nedir?
8. İade nedenlerine göre toplam iade adedi ve iade tutarı nedir?
9. Ürün gruplarına göre iade oranı nedir (iade adedi / satış adedi)?
10. 2026'da en çok satan 10 ürün hangileri, markalarıyla birlikte göster.
11. Vadesi geçmiş borcu olan bayiler hangileri ve vadesi geçmiş tutarları ne kadar?
12. Şehirlere göre bayi sayısı ve bayi başına ortalama net satış nedir?
13. İskonto oranı %10'un üzerinde olan bayilerin bu yılki net satışları nedir?
14. Son stok görüntüsüne göre depoda stoğu en düşük 10 ürün hangileri?
15. Geçen yılın aynı dönemine göre bu yıl hangi ürün gruplarında büyüdük?

Refinements to try on any of them:

- "Sadece Marmara ve Ege olsun."
- "Grafiği çizgi grafik yap."
- "Tabloya bayi kodunu da ekle."
- "Bunu aylık kır."
- "İlk 5 ile sınırla."

### Fresh Foods (`foods@demo.local`)

1. ★ Süt ürünlerinde fire maliyeti aylara göre nasıl değişiyor?
2. ★ Ege bölgesinde son 6 ayda satışlar neden arttı, hangi zincir büyüdü?
3. ★ Haftanın günlerine göre ortalama günlük satışlar nasıl?
4. Zincirlere göre bu yılki net satışlar nedir?
5. En çok satan 10 ürün hangileri?
6. Kategorilere göre fire maliyeti ve satışa oranı nedir?
7. Fire nedenlerine göre toplam fire maliyeti nedir?
8. Şehirlere göre mağaza sayısı ve mağaza başına ortalama ciro nedir?
9. Mağaza büyüklüğüne göre ortalama günlük satış nedir?
10. Son 3 ayda satışı bir önceki 3 aya göre en çok artan 10 mağaza hangileri?
11. Aylık net satış trendi nasıl?
12. Bölgelere göre satışların yüzde payı nedir?
13. Fire miktarı en yüksek 10 ürün hangileri, markalarıyla birlikte?
14. Hafta sonu ve hafta içi satışlarını kategori bazında karşılaştır.
15. Geçen ayın en yüksek cirolu 5 mağazası ve zincirleri hangileri?

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| "Yapay zekâ servisi şu an yoğun" | Gemini quota or network. The free tier allows only a few smart-model calls per day; set `GEMINI_MODEL_SMART` to the fast model or use `LLM_PROVIDER=mock` |
| No email in Mailpit after WF-01 | The schedule isn't due yet (see step 3), or `make n8n-import` wasn't run after `make reset` |
| No WF-03 alert | Run `make env-db` (Vault settings are wiped by `supabase db reset`; `make reset` re-runs it) |
| Mobile can't reach the API on Android | Use `make mobile-android` (it uses `10.0.2.2`) |
