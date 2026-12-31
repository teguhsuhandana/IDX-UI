# IDX-UI Baseline Application Audit

Audit date: 2026-12-31
Target repository: teguhsuhandana/IDX-UI
Audited baseline: main at 643dd744cf4816d9e8ba67a465e6e65bf2c92269
Status: static repository audit; no production changes, no database writes, no deployment.

## 1. Application entry point and active frontend

Verified:
- `index.html` loads `/src/web/main.tsx`.
- `src/web/main.tsx` mounts `src/web/App.tsx` inside React StrictMode and BrowserRouter.
- Vite build configuration is in `vite.config.ts`; Vercel rewrites API requests to `api/[...route].ts` and other paths to `index.html`.
- Therefore, the Vercel SPA entry is `src/web`, not the older `src/Main.tsx` / `src/App.tsx` branch.
- Root `src/App.tsx` and `src/Main.tsx` are a separate legacy Panen Dividen UI using localStorage sample holdings. They are not the entry loaded by current `index.html`.
- `deno.json` declares `exports: ./src/Views/Main.tsx`, but that path is absent from the repository tree. This is a configuration inconsistency to investigate; it does not by itself prove Vercel's Vite build is broken.

## 2. Active routes and menu coverage

Routes declared in `src/web/App.tsx`:
- Beranda: `/`
- Portofolio: `/portofolio`
- My Wealth: `/my-wealth`
- Kalender Dividen: `/kalender-dividen`
- Discovery: dividen, financial, valuasi, watchlist
- Saham: daftar, sektoral, laporan-tahunan, public-expose
- Sector detail: `/saham/sektoral/:sektor`
- Stock detail: `/saham/:kode`
- Tools: dividend calculator and portfolio planning
- Framework: `/framework`

Verified incomplete menu items:
- `/saham/laporan-tahunan` currently renders a ComingSoon placeholder.
- `/saham/public-expose` currently renders a ComingSoon placeholder.
- The `PenyaringGerbang` page exists in the source tree but is not imported or routed from `src/web/App.tsx`; it is not reachable from the active menu/router.
- The active menu does not expose all source-tree pages/components. Presence of a file is not proof that a feature is connected.

## 3. Data and API architecture

Verified:
- Active frontend API helper `src/web/lib/api.ts` reads `/api/dashboard` and writes through `/api/manual`, `/api/portfolio`, and `/api/wealth`.
- Active Vercel API handler `api/[...route].ts` creates a LibSQL client using `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.
- The API's current read endpoints include `/api/health`, `/api/candidates`, `/api/kalender`, `/api/drip`, `/api/screener`, `/api/fundamental`, and `/api/dashboard`.
- Current write endpoints include POST/DELETE for portfolio and wealth, and POST for manual gate values. Writes require `x-admin-key` matching server-side `ADMIN_KEY`.
- `ensureTables()` creates `portfolios`, `gerbang_manual`, and `wealth_items` with CREATE TABLE IF NOT EXISTS. This is additive but still must be considered during production API calls.
- `/api/screener` and `/api/fundamental` read annual data from `fund_tahunan` and dividends from `fund_dividen`.
- The API labels annual fundamental source as yfinance (secondary/unverified).
- Separately, `src/server/Database.ts` is a Deno/Drizzle SQLite implementation. It is not the DB client used by the Vercel handler inspected above. Do not treat its SQLite file as the active Vercel/Turso database without further deployment evidence.

## 4. Persistence and cross-device behavior

Verified:
- Watchlist is persisted in browser `localStorage` under `nd_watchlist`; it is browser/device-local, not synchronized through the API.
- Admin key is persisted in browser `localStorage` under `nd_admin_key`; a 401 clears it.
- The root legacy app stores sample holdings in `localStorage`, but that root app is not the current Vercel entry.
- Portfolio and wealth writes are API-backed through Turso; read-after-write behavior and data integrity still need runtime tests.

## 5. Data and calculation risks requiring validation

Static review identified items requiring tests, not automatic proof of defects:
- Dividend calendar derives estimated cum, recording, and payment dates from ex-date; comments acknowledge no official holiday calendar and estimated payment date. UI must keep estimates clearly distinguished from official dates.
- The legacy `fairValue` / `mosPct` fields are labelled in stock detail/table as an old formula and not validated; must not be treated as SQP-ID's approved fair value.
- DRIP logic assumes monthly close purchases in 100-share lots and assigns dividend events by ex-date month; validate against intended user rules and edge cases.
- Portfolio dashboard calculates received dividends from ex-dates on/after buy date; test actual entitlement rules, buy-date/ex-date boundaries, duplicate transactions, and multiple lots.
- Annual fundamentals are sourced from yfinance and not reconciled to audited IDX filings. XBRL must remain separate until its facts reconcile.
- `/api/screener` uses a hard-coded SBN baseline and DDM assumptions; confirm these against the currently approved SQP-ID master brief before any formula change.
- Watchlist's localStorage-only persistence conflicts with cross-device synchronization expectations if multi-device use is required.

## 6. Workflows observed

- `update.yml`: weekday scheduled update of share data, plus manual dispatch.
- `update_fundamental.yml`: weekly scheduled annual fundamental update, plus manual dispatch.
- `update_harga_bulanan.yml`: monthly scheduled price history update, plus manual dispatch.
- Recent GitHub Actions history contains successful runs for the share-data and monthly-price workflows and a successful fundamental update. One fundamental run is cancelled. A successful workflow run proves the job completed, not that every field is accurate or reconciled.

## 7. Test coverage and verification limitations

- `package.json` exposes only `build` and `dev` scripts; no npm test or lint script is declared there.
- `deno.json` declares Deno check/test tasks, but the active Vercel build path is Vite through `package.json`. The test suite and CI coverage must be verified separately.
- This audit is static source inspection plus GitHub Actions run metadata. It does not yet prove responsive behavior, every button interaction, production API response correctness, live database integrity, or end-to-end workflows.
- No production endpoint was called with write methods; no secrets were read; no database was changed.

## 8. Recommended next audit phases

1. Confirm exact production deployment commit and Vercel build status.
2. Run a clean Vite build and TypeScript check in an isolated environment.
3. Build a route-to-component-to-API matrix for every active menu.
4. Add unit tests for financial calculations and date boundaries before changing formulas.
5. Test API input validation, authorization, error handling, and read-after-write using a disposable database.
6. Inspect data provenance, freshness, missingness, currency, units, and issuer coverage in the current database using read-only queries.
7. Only after baseline tests pass, continue XBRL ingestion in isolation with raw-fact provenance and reconciliation tests.

## Preservation statement

This audit file is documentation only. It does not change the active frontend, API, database schema, workflows, production secrets, Vercel project, or main branch.
