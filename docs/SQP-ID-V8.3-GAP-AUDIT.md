# Audit Gap Mesin SQP-ID terhadap V8.3

Tanggal audit: 31 Desember 2026  
Basis kode: branch `fix/non-finite-yfinance-values`, commit `2f25492c9ea7081522a1ecfc5a5e43d5c34034a0`  
Acuan: SQP-ID EIS Master Analysis & Implementation Report, bagian 3, 5, 6, dan 7.

> Audit statis. Tidak mengubah bobot, formula, ambang, atau keputusan investasi. Kode saat ini memberi label V8.5 pada beberapa file, sedangkan dokumen EIS yang diaudit merujuk V8.3. Perbedaan versi harus diselesaikan sebelum formula diselaraskan.

## Ringkasan

Terdapat dua jalur yang berbeda:
1. `src/server/services/Composite.ts`: ranking relatif Min-Max dengan bobot Value 40%, Quality 30%, Momentum 30%. Ini bukan skor 10 dimensi SQP-ID.
2. `src/web/lib/gates.ts` dan `src/web/lib/sqp.ts`: gerbang, DDM, MOS, dan matriks keputusan berlabel V8.5; belum mencakup keseluruhan decision engine V8.3.

Keduanya tidak boleh ditampilkan seolah-olah satu skor SQP-ID yang lengkap.

## Temuan

| Prioritas | Lokasi | Kondisi saat ini | Kesenjangan / risiko |
|---|---|---|---|
| P0 | `gates.ts` | Tidak ada completeness gate umum | Data parsial masih dapat menghasilkan status gerbang tanpa status kelayakan data keseluruhan. |
| P0 | `gates.ts` | Automatic Disqualifier tidak lengkap | Going concern, opini auditor, default, fraud terkonfirmasi, forced delisting/suspensi, rights issue dilutif berulang, dan dividen dari utang baru belum menjadi veto sebelum scoring. |
| P0 | `gates.ts` | NOPAT memakai tarif pajak tetap 22%; invested capital = ekuitas + utang - kas per tahun | EIS meminta effective tax rate dan average invested capital; 22% harus diperlakukan sebagai asumsi, bukan fakta terverifikasi. |
| P0 | `gates.ts` | WACC harus diisi manual | Belum ada kalkulasi risk-free, beta, ERP, cost of debt, pajak, dan bobot modal dengan tanggal/sumber. |
| P0 | `gates.ts` | Bank hanya dideteksi dari kata “bank”; G6/Q3/Q4 bank belum dapat diuji | Belum ada modul CAR, NPL, LDR, kualitas aset, dan metrik bank yang sesuai. |
| P1 | `gates.ts` | Hanya DDM tersedia di `valuasiDdm` | Belum ada metode sektoral lengkap: DCF, PER/PBV, RNAV, SOTP, dan valuasi komoditas ternormalisasi. |
| P1 | `sqp.ts` | Ada formula arus DPS + terminal EPS x PER dan Gordon DDM | Harus dipetakan jelas ke metode resmi; jangan menyebut formula tersebut DCF berbasis FCF/WACC tanpa definisi yang sesuai. |
| P1 | `sqp.ts` | Decision matrix memakai ember, IRR, MOS, zona FV x 0,8 dan ambang tambahan | Perlu rekonsiliasi terhadap versi metodologi otoritatif; jangan menganggap aturan V8.5 otomatis sama dengan V8.3. |
| P1 | `Composite.ts` | Composite 40/30/30 berdasarkan PER, PBV, ROE, ROA, DER, momentum | Berbeda dari bobot 10 dimensi V8.3: 12/8/15/15/10/10/10/5/10/5. Pisahkan label ranking screener dan skor SQP-ID. |
| P1 | `gates.ts` | Payout diperkirakan berdasarkan tahun ex-date dan jumlah saham tahunan | Perlu penyesuaian corporate action, konsolidasi, dan rekonsiliasi DPS. |
| P1 | `gates.ts` | G1 memakai laba minimum x payout minimum dibagi saham terakhir | Asumsi konservatif perlu diuji terhadap split/perubahan saham dan konsistensi unit. |
| P1 | `gates.ts` | Q3 memakai median CFO/NI dan FCF positif; capex diperlakukan dengan nilai absolut | Definisi capex provider harus dinormalisasi agar tanda arus kas tidak salah. |
| P1 | `gates.ts` | JENDELA = 4, komentar menyebut pedoman 5 tahun diturunkan atas keputusan pengguna | Perlu konfirmasi versi metodologi: 4 atau 5 tahun. |
| P2 | API fundamental dan `useFundamental.ts` | Data tahunan tidak membawa lineage lengkap ke UI | Belum ada metadata konsisten untuk sumber, tanggal publikasi/pengambilan, unit, currency, scope, audited status, restatement, dan validation status. |
| P2 | `ValuasiDdm.tsx` | Ke ditampilkan sebagai angka statis 12,785% | Tanggal dan sumber risk-free/ERP tidak tersedia; angka berpotensi dianggap selalu mutakhir. |

## Bobot resmi V8.3

| Dimensi | Bobot |
|---|---:|
| Business Quality | 12% |
| Economic Moat | 8% |
| Financial Strength | 15% |
| Cash Flow Quality | 15% |
| Profitability & Value Creation | 10% |
| Management & Governance | 10% |
| Valuation Attractiveness | 10% |
| Dividend Sustainability | 5% |
| Risk | 10% |
| Liquidity & Portfolio Fit | 5% |

Rubrik: 90–100 superior; 70–89 baik; 50–69 rata-rata; 30–49 di bawah rata-rata; 0–29 buruk. Skor dan MOS tidak saling menggantikan. Automatic Disqualifier harus diperiksa sebelum scoring.

## Urutan implementasi

1. Kunci versi metodologi: V8.3 atau V8.5; selesaikan konflik jendela 4 vs 5 tahun dan aturan tambahan.
2. Bangun data contract dan completeness gate: periode, unit, currency, scope, sumber, restatement, audited status, missing/conflict.
3. Bangun Automatic Disqualifier berbasis bukti, tanggal efektif, sumber, status aktif/pemulihan, dan veto sebelum scoring.
4. Fundamental engine: revenue growth/CAGR, CFO vs NI, FCF, net debt, effective tax, NOPAT, average invested capital, ROIC, WACC, EVA.
5. Modul sektoral: bank, properti, komoditas, holding/konglomerat, dan non-keuangan.
6. Valuation engine: Bear/Base/Bull, metode sektoral, sensitivitas, blended FV, confidence, MOS, sumber asumsi.
7. Scoring 10 dimensi dan decision matrix; pisahkan dari ranking screener 40/30/30.
8. Audit trail dan immutable snapshot: analysis_run_id, data cutoff, sumber, versi framework/formula, asumsi, bukti disqualifier, skor, confidence, MOS, keputusan.
9. Pengujian formula, multi-sektor, data hilang/konflik, restatement, corporate action, dan regresi keputusan.

## Batasan

- Audit statis; belum menguji semua respons API terhadap database.
- Tidak ada koneksi atau penulisan database produksi.
- Tidak ada formula/ambang yang diubah.
- Perubahan metodologi menunggu versi acuan dipastikan dan setiap formula memiliki test numerik yang dapat direproduksi.
