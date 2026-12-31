# SQP-ID V8.3 — Implementation Traceability & Gap Register

Status: audit baseline for the next implementation phase. This document does not change scoring, thresholds, production data, or deployment.

## Authority and version decision

The canonical methodology is the user's `Pasted text.txt`, Section F: **SQP-ID Institutional V8.3 Final (F.0–F.31)**. V8.3 supersedes V8.1/V8.2. The repository currently contains components explicitly labelled V8.5. Those components are legacy/provisional implementation and must not be presented as a faithful V8.3 engine.

The approved operational data window remains **4 fiscal years** (user decision recorded 30 Dec 2026). This is a documented operational deviation from any longer window in repository comments; it does not authorize changing V8.3 weights or rules.

## Canonical V8.3 scoring contract

| Dimension | Weight |
|---|---:|
| Business Quality | 12% |
| Economic Moat | 8% |
| Financial Strength | 15% |
| Cash Flow Quality | 15% |
| Profitability & Value Creation (ROIC/WACC/EVA) | 10% |
| Management Quality & Governance | 10% |
| Valuation Attractiveness | 10% |
| Dividend Sustainability | 5% |
| Risk | 10% |
| Liquidity & Portfolio Fit | 5% |
| **Total** | **100%** |

Score each dimension 0–100 using the V8.3 rubric. Final score is the weighted sum. Confidence is separate from the score and determines minimum MOS: High 15%, Medium 25%, Low 35%+. Score bands: >80, 60–80, 40–60, and <40, subject to disqualifiers, MOS and the more-conservative decision rule.

## Traceability against the current repository

| V8.3 requirement | Current repository evidence | Status / required work |
|---|---|---|
| 10-dimension score with exact weights (F.3–F.4) | `src/server/services/Composite.ts` uses Value 40% / Quality 30% / Momentum 30%; `src/web/lib/sqp.ts` has a separate V8.5 decision helper | **NOT IMPLEMENTED**. Build a separate V8.3 score engine; do not reuse/relabel Composite as V8.3. |
| Business quality (F.5) | No complete evidence-backed rubric across revenue quality, earnings quality, model, competitive position and runway | **GAP**. Define evidence inputs and score rubric. |
| Economic moat (F.6) | No complete moat classification/scoring workflow | **GAP**. No moat / Narrow / Strong with durability and destruction evidence. |
| Financial strength + minority interest (F.7) | Annual data fields exist; lineage work is on PR #2; minority-interest adjustment not shown as a complete engine | **PARTIAL**. Add liquidity, debt maturity/refinancing, CFO interest coverage, and parent/NCI bridge. |
| Cash flow quality (F.8) | Existing gate has CFO/NI and FCF proxy; maintenance vs growth capex and working-capital bridge are absent | **PARTIAL**. Add CFO reconciliation, maintenance capex evidence and owner earnings. |
| ROIC/WACC/EVA (F.9, F.9-A) | Existing gate estimates NOPAT using fixed 22% tax and invested capital proxy; `sqp.ts` uses SBN + fixed premium | **NOT V8.3-COMPLIANT**. Implement sourced risk-free, Indonesia ERP, beta, cost of equity, after-tax cost of debt, market/book weights, effective tax, invested capital and EVA. |
| Management & governance (F.10) | Existing manual G7 field is not the complete V8.3 evidence rubric | **PARTIAL**. Add capital allocation, related parties, minority treatment, insider ownership, communication and governance evidence. |
| Multi-method valuation (F.11–F.12) | DDM page and generic PER gates exist; no complete PER/PBV/DCF/dividend triangulation and blended Bear/Base/Bull valuation | **NOT IMPLEMENTED**. Build method eligibility, assumptions, scenario outputs, method weights and valuation audit. |
| MOS and confidence (F.13–F.14) | MOS helper and confidence minimum helper exist in `sqp.ts`; confidence workflow and scenario sensitivity are incomplete | **PARTIAL**. Enforce MOS per Bear/Base/Bull and confidence; sensitivity for growth, WACC, terminal growth, margin and capex. |
| Historical valuation / peers (F.15–F.16) | Not verified as complete in current code | **GAP**. Add history and comparable-company evidence with periods/sources. |
| Liquidity screening (F.17) | No complete ADTV, spread and free-float assessment in V8.3 scoring | **GAP**. Keep thresholds qualitative unless the canonical brief or user approves numeric thresholds. |
| Dividend sustainability (F.18) | Dividend history and DDM helpers exist; corporate-action adjustment and full earnings/cash coverage lineage are incomplete | **PARTIAL**. Preserve gross/net yield, tax as a dated assumption, payout investigation and corporate-action evidence. |
| Risk scoring (F.19) | Existing risk/disqualifier checks do not implement full risk category, probability, impact, permanence and mitigation scoring | **GAP**. Build a traceable risk register. |
| Automatic disqualifiers + recovery (F.20) | `src/web/lib/disqualifiers.ts` now implements seven evidence-driven conditions and recovery states | **DOMAIN ENGINE IMPLEMENTED; DATA FEED/UI INTEGRATION GAP**. Missing evidence remains UNKNOWN; recovery requires full rescreen. |
| Red flags / catalysts / thesis / invalidation (F.21–F.23) | No complete structured evidence workflow verified | **GAP**. Add risk findings, catalyst type, Bull/Base/Bear thesis and invalidation. |
| Fair-value change audit and review cadence (F.24–F.25) | No complete persisted valuation-change audit / review-trigger workflow verified | **GAP**. Persist prior/current assumptions and next-review triggers. |
| Decision matrix (F.26) | `src/web/lib/decisionV83.ts` applies disqualifier override, score bands, confidence MOS floor and conservative decisions | **DOMAIN ENGINE IMPLEMENTED; UI/API INTEGRATION GAP**. |
| Position sizing / concentration (F.27, F.27-A) | `src/web/lib/portfolioFitV83.ts` computes market-value weights and concentration alerts | **DOMAIN ENGINE IMPLEMENTED; live portfolio data/UI integration GAP**. Limits remain heuristic alarms. |
| Sector modules (F.28) | `src/web/lib/sectorMetricsV83.ts` defines metric completeness contracts for bank, plantation, commodity, FMCG, retail, telecom, conglomerate, distribution/industrial, property and pharma | **METRIC CONTRACTS IMPLEMENTED; data population/valuation/UI integration GAP**. Insurance/multifinance remains out of scope per V8.3. |
| Data integrity (F.29) | PR #2 adds annual/dividend/bank lineage contract and a BBCA FY2024 official-report fixture | **PARTIAL**. Still need official XBRL fact-level reconciliation, primary-source ingestion, restatement handling and issuer-wide coverage. |
| Horizon / FCA (F.30) | Not verified as a structured workflow | **GAP**. Separate fundamental value from trading restrictions/liquidity and retain 5–10y horizon. |
| Golden rules / output schema (F.31, G) | Some UI summaries exist; no complete 23-section report schema verified | **GAP**. Ensure every investment analysis emits required sections and FACT/ASSUMPTION/ESTIMATE/OPINION/RISK labels. |

## Status update — domain utilities added on 31 Dec 2026\n\nThe branch now contains separate V8.3 utilities: `disqualifiers.ts`, `scoringV83.ts`, `rubricV83.ts`, `capitalCostV83.ts`, `qualityV83.ts`, `sectorMetricsV83.ts`, `valuationMethodsV83.ts`, `valuationV83.ts`, `decisionV83.ts`, `portfolioFitV83.ts`, `riskGovernanceV83.ts`, and `reportV83.ts`. These are domain utilities and evidence validators. They are not yet wired end-to-end into all UI pages, API responses, persisted analysis history, or report rendering. They require issuer-level evidence ingestion, methodology review, and integration tests. Latest CI run #111 passed 56/56 Node tests, Vite build, 4 Python fixture/migration tests, and updater compilation.\n\n## Non-negotiable implementation controls

1. Automatic Disqualifier Check must run before score or valuation-based decision. Recovery must be proven against the exact V8.3 conditions; no automatic restoration of an old score.
2. Unknown or unreconciled data must result in `DATA TIDAK CUKUP` / `BELUM BISA DIUJI`, never a fabricated number or implicit pass.
3. Keep bank valuation on PBV–ROE–Cost of Equity–growth. Do not apply generic industrial FCF/EBITDA/ROIC assumptions to banks.
4. Keep valuation as Bear/Base/Bull ranges with method eligibility, weights, confidence, MOS and sensitivity. Do not expose a DDM-only output as final fair value.
5. Do not invent numeric liquidity thresholds; V8.3 describes ADTV/spread/free float qualitatively.
6. Preserve the approved 4-year data window as a separately documented user decision. Do not alter the canonical V8.3 100% weights.
7. No live migration, bulk import, production database write, merge, or production deployment is authorized by this audit.

## Recommended implementation sequence

1. Freeze V8.3 as the only target scoring/decision specification and register the V8.5 code paths as legacy.
2. Build and test the disqualifier engine and recovery state machine first.
3. Build the 10-dimension evidence/scoring registry with exact weights and confidence handling.
4. Complete financial strength, cash-flow, ROIC/WACC/EVA and sector-specific metric contracts.
5. Build valuation adapters (PER, PBV, DCF, dividend) and Bear/Base/Bull blending, MOS and sensitivity.
6. Build risk, liquidity, dividend sustainability, portfolio concentration, thesis and review/audit trails.
7. Only after fixture coverage and live schema review, plan controlled migration and primary-source ingestion.

## Scope of this audit

This is a source-code traceability audit, not proof that the methodology has been implemented or validated. PR #2 remains draft/unmerged. The migration is not applied to a live database. No production data or production deployment was changed.

## Integrasi aplikasi dan pemeriksaan database (31 Des 2026)

- `src/web/lib/sqpV83Service.ts` mengorkestrasi Automatic Disqualifier, scoring, valuation blending, decision guard, portfolio fit, risk register dan report assembly.
- API `POST /api/sqp-v83/analysis` menjalankan evaluasi dan menyimpan snapshot input/output; `GET /api/sqp-v83/history?code=...` membaca histori. Keduanya dilindungi ADMIN_KEY. Tabel histori disediakan pada migration, belum diterapkan.
- UI workbench `/sqp-id-v83` tersedia di branch, ditautkan dari detail emiten, Cek Saham, dan Penyaring Gerbang. Workbench menerima payload JSON terstruktur; template default sengaja incomplete agar tidak menghasilkan rekomendasi tanpa bukti.
- Report assembly mengisi bagian Executive Summary, Valuation, Fair Value Range, MOS, Automatic Disqualifier, Score, Final Decision, Portfolio Fit, dan Risk dari hasil engine. Bagian narasi/riset lainnya tetap memerlukan evidence dan input analyst; validator mengunci kelengkapan 23 bagian.
- Parser `tools/parse_idx_xbrl_instance.py` dapat membaca XBRL XML/ZIP dan mengekstrak facts, contexts, units, dimensions, decimals dan provenance file. Fixture test diberi label synthetic, bukan data resmi BBCA. Fact mapping dan reconciliation BBCA masih menunggu instance ZIP resmi.
- Read-only audit Turso berhasil dijalankan melalui GitHub Actions. Live schema: `fund_tahunan` memiliki PK `(kode,tahun)` dan `fund_dividen` memiliki PK `(kode,tanggal)`, sesuai composite FK migration. Tiga lineage tables dan history table belum ada.
- Live coverage snapshot: `stock_screener` 917 baris; `fund_tahunan` 3.019 baris / 652 emiten (2021–2026), seluruhnya bersumber `yfinance`; 630 emiten memiliki record untuk seluruh jendela 2022–2025; `fund_dividen` 5.212 baris / 476 emiten. Ini coverage database, bukan hasil validasi laporan primer.
- Migration compatible pada level key references terhadap live schema yang diperiksa. Belum diterapkan; sebelum apply tetap perlu verifikasi coverage 4 tahun, FK enforcement aktual Turso, dan backup/rollback plan.
## Hasil penerapan migration dan seed bukti BBCA (31 Des 2026)

- Migration additive berhasil diterapkan ke Turso live melalui Node `@libsql/client`; 8 statement dijalankan dan empat tabel baru diverifikasi ada: `fund_tahunan_quality`, `fund_dividen_quality`, `fund_bank_metrics_quality`, `sqp_v83_analysis_history`.
- Foreign-key metadata pada ketiga tabel quality diverifikasi menunjuk ke composite keys parent yang benar. Audit read-only setelah penerapan: `quality_tables_exist=true`, `history_table_exists=true`, `quality_foreign_keys_match=true`.
- Satu record metrik bank BBCA FY2024 berhasil di-upsert dari laporan resmi BCA: laba bersih pemilik induk IDR 54.836.305 juta; ekuitas pemilik induk IDR 262.640.621 juta; ROE 24,6%; NIM 5,8%; gross NPL 1,8%; LDR 78,4%.
- CAR sengaja null karena sumber highlight dan narasi yang diperiksa tidak konsisten (29,4% vs 29,1%). Cost of Credit FY2024 juga null karena angka 0,3% yang ditemukan adalah target FY2025, bukan realisasi FY2024. Record disimpan AUDITED/KONSOLIDASI tetapi status kualitas tetap PARTIAL saat divalidasi.
- Audit terbaru menghitung satu issuer dengan metrik bank bersumber primer; 3.019 annual rows/652 issuers masih seluruhnya yfinance. Empat tahun 2022–2025 lengkap pada 630 issuers, namun tidak diverifikasi primer.
- File binary `BBCA_2024.zip` tidak ditemukan di Library/attachments; yang tersedia hanya hasil terminal yang ditempelkan. Karena itu parser belum dijalankan terhadap binary resmi yang sama di CI, dan tidak ada klaim rekonsiliasi XBRL fact-by-fact.