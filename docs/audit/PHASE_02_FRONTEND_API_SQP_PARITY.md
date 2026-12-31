# Phase 2 — Active Frontend, API Contract, and SQP-ID Parity Audit

Date: 2026-12-31
Audited source ref: `main` at `643dd744cf4816d9e8ba67a465e6e65bf2c92269`

## Scope
Read-only inspection of the active Vite/React frontend, route table, frontend API client, serverless API handler, and SQP-ID evaluator. No application code or production data was changed.

## Active frontend entry and routes
- `index.html` loads `/src/web/main.tsx`.
- `src/web/main.tsx` mounts `src/web/App.tsx` under React Router's BrowserRouter.
- Active routes from `src/web/App.tsx`:
  - `/` — Beranda
  - `/portofolio` — Portofolio
  - `/my-wealth` — MyWealth
  - `/kalender-dividen` — KalenderDividen
  - `/discovery/dividen`, `/discovery/financial`, `/discovery/valuasi`, `/discovery/watchlist` — Discovery variants
  - `/saham/daftar`, `/saham/sektoral`, `/saham/laporan-tahunan`, `/saham/public-expose` — Saham variants
  - `/saham/sektoral/:sektor` — SektorDetail
  - `/saham/:kode` — DetailSaham
  - `/tools/kalkulator-dividen` — Kalkulator
  - `/tools/perencanaan` — Tools plan
  - `/framework` — Framework
  - unknown routes redirect to `/`.
- `Saham.tsx` explicitly renders ComingSoon for annual reports and public expose. The descriptions say source data is not yet available.
- `PenyaringGerbang.tsx`, `CekSaham.tsx`, and `ValuasiDdm.tsx` exist in the repository tree but are not imported or routed by the active `src/web/App.tsx`. Their presence in the repo does not mean users can reach them in the deployed app.
- `src/App.tsx` / `src/Main.tsx` and Deno-side files are separate legacy implementation paths; do not treat them as active Vite route entry points without deployment evidence.

## Frontend API contract
- `src/web/lib/api.ts`:
  - `getDashboard()` -> GET `/api/dashboard`.
  - `adminWrite()` -> POST/DELETE selected API routes with `x-admin-key`.
  - Admin key is cached in browser `localStorage` under `nd_admin_key`; if absent, the browser prompts for it. A 401 clears the local key.
  - JSON parse errors are converted to an empty object; non-2xx response throws API `error` or generic HTTP status.
- Additional page-level calls found:
  - `/api/screener` from portfolio page.
  - `/api/fundamental?code=...` from fundamental hook.
  - `/api/kalender?bulan=...` from dividend calendar.
- Browser-only local state found:
  - Watchlist key `nd_watchlist` in `src/web/lib/useWatchlist.ts`.
  - Annual target key `nd_target_tahunan` in `Portofolio.tsx`.
  - Admin key `nd_admin_key` in `api.ts`.
  These settings do not synchronize across browsers/devices by design of localStorage.

## API handler inventory
The active `api/[...route].ts` uses `@libsql/client` and Turso environment variables. Exact route branches found:
- Public GET: `/api/health`, `/api/candidates`, `/api/kalender`, `/api/drip`, `/api/screener`, `/api/fundamental`, `/api/dashboard`.
- Admin-key protected writes: POST `/api/manual`, POST/DELETE `/api/portfolio`, POST/DELETE `/api/wealth`.
- `ensureTables()` creates only `portfolios`, `gerbang_manual`, and `wealth_items` if absent. It does not create the source tables `stock_screener`, `stock_summary`, `fund_tahunan`, `fund_dividen`, or `harga_bulanan`; those are populated/maintained by external data workflows.
- API source has catch-all 500 response returning the error message. This needs review for safe production error disclosure.
- API uses public GET access for portfolio/wealth/dashboard data. Confirm this is the intended privacy model before any access-control redesign.
- Writes compare the supplied `x-admin-key` against server-side `ADMIN_KEY`. No secret value was read or logged.

## SQP-ID evaluator parity — exact static check
- Frontend evaluator file: `src/web/lib/gates.ts`, blob SHA `90aca02c15538f82aff5c479ea97dadf4ee8c3ef`, 14,997 characters.
- API handler: `api/[...route].ts`, blob SHA `218de4e9a26d0953593b5205fabd6e88aeee4b61`.
- Extracted API evaluator text from its evaluator header up to the API-only database client declaration.
- Result: exact text equality with the full frontend `gates.ts` content after trimming trailing whitespace. This confirms the two current evaluator copies are byte-for-byte equivalent at the inspected commit.
- This is a static source parity check, not an executed unit test. Runtime input/output equivalence remains untested.
- Both copies currently encode: 4-year window; `KE_DASAR_PERSEN = 12.785`; `SBN_DASAR = 7.785` in API screener; estimated 22% tax in automated ROIC; banks use ROE >=15% for Q1; bank G6/Q3/Q4 are explicitly untestable in this source. These assumptions are documented as audit targets, not changed here.

## Calculation and data caveats found in source
- Dividend entitlement in dashboard is calculated using dividend ex-date greater than or equal to the buy date. This requires boundary tests against actual entitlement rules and duplicate-event data.
- Calendar generates estimated cum/recording/payment dates from ex-date and explicitly instructs users to check official IDX schedule.
- DRIP code in API is a monthly simulation; it credits dividends by ex-date month and assumes lot-sized purchases. Needs test fixtures for timing, empty price months, price zero/null, and dividend events.
- Screener identifies source as yfinance secondary and UNVERIFIED in API response.
- `fairValue` / `mosPct` fields in stock type exist separately from the DDM result. Their provenance and use in UI need a dedicated audit before they are represented as approved SQP-ID fair value.
- Admin write key is stored in localStorage; review threat model, key rotation, shared-device behavior, and exposure risk. No key was accessed.

## Verification performed
- Retrieved full active route table and API handler from GitHub main.
- Retrieved frontend API client and gate evaluator.
- Enumerated active route branches and API route branches from source text.
- Enumerated route/page files from recursive Git tree.
- Compared frontend gate evaluator against the embedded API evaluator and confirmed exact text equality.
- Confirmed current branch/main refs remained separate before this audit document update.

## Not performed
- No Vite build, TypeScript check, lint, unit tests, or browser E2E.
- No API HTTP calls against production.
- No production database reads or writes.
- No secrets accessed.
- No UI changes, schema changes, workflow changes, merge, or deployment.

## Prioritized work queue
1. Obtain a safe isolated build runner on the exact main commit; run clean install, Vite build, and TypeScript check.
2. Add deterministic test fixtures for gate evaluator and DDM; test missing values, negative values, duplicate years, unsorted rows, zero equity, payout >100%, and bank/non-bank branches.
3. Add fixtures for dashboard dividend entitlement, DRIP monthly sequencing, and calendar estimates.
4. Audit API input validation, read privacy, error disclosure, admin key lifecycle, and response contracts without changing production behavior.
5. Run read-only schema/data provenance checks for source tables and data freshness.
6. Only after the above, proceed to XBRL parser validation and additive integration design.

## Exit criteria
- Build and typecheck pass on exact source commit.
- Financial calculation fixtures pass with expected results approved against the current SQP-ID master brief.
- API and database behavior has been verified in a disposable environment.
- Route-by-route browser tests pass before any feature is declared complete.
