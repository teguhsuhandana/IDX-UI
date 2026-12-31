# Phase 3 — Financial Calculation Source Review (Static)

Date: 2026-12-31
Audited source ref: `main` at `643dd744cf4816d9e8ba67a465e6e65bf2c92269`

## Status
Static code review only. No calculation functions were executed, no tests were added to the application, and no formula or production data was changed. This phase identifies deterministic edge cases that need fixtures before any code correction.

## Files inspected
- `src/web/lib/sqp.ts`
- `src/web/lib/portfolio.ts`
- `src/web/lib/calc.ts`
- `src/web/lib/drip.ts`
- `src/web/lib/kalender.ts`
- `src/web/lib/gates.ts`
- `api/[...route].ts`
- `src/web/pages/CekSaham.tsx`
- `src/web/pages/PenyaringGerbang.tsx`
- `src/web/pages/ValuasiDdm.tsx`

## Findings requiring tests

### F3-01 — XIRR assumes a conventional cash-flow series
File: `src/web/lib/portfolio.ts`
- `xirr()` uses bisection on fixed bounds [-0.99, 10] and assumes the NPV function has a root bracketed by those bounds.
- It checks only `flo * fhi > 0`. Multiple sign changes can yield multiple roots; bisection may select one arbitrarily or return NaN despite economically meaningful roots.
- Invalid date strings propagate NaN through Date.parse and the NPV function.
- Test cases required: standard one-investment/multiple-dividend/terminal-value; no sign change; multiple sign changes; invalid dates; same-day flows; zero/negative values; roots outside bounds.
- Do not change solver without approved expected results and a defined convention for multiple roots.

### F3-02 — Portfolio XIRR input granularity may not represent transaction history
File: `src/web/lib/portfolio.ts`
- Summary builds one negative cash flow per holding using aggregated `costBasis` and a single `buyDate`, then dividends and terminal market value.
- If a holding contains multiple purchases at different dates, this representation cannot reproduce a transaction-level money-weighted return unless upstream `buyDate` and `costBasis` are deliberately defined to represent that aggregate.
- Inspect actual API payload/data model and UI semantics before calling this a defect. Required tests should include multiple lots/purchase dates and partial sales if supported.

### F3-03 — DRIP has no explicit validation for invalid input values
File: `src/web/lib/drip.ts` and API copy in `api/[...route].ts`
- A zero/negative/non-finite closing price, invalid lot size, negative contribution, or non-finite dividend can produce invalid arithmetic (including division by zero or invalid lot counts).
- `tahun <= 0` is especially risky: `slice(-(tahun * 12))` becomes `slice(0)` when the argument is zero, selecting the full price history instead of zero rows.
- Missing calendar months in the price series mean contributions occur per available row, not necessarily every calendar month.
- Required tests: years 0/negative/decimal/very large; empty price series; missing months; close <= 0; lot size <= 0; invalid dates; negative dividend; negative contribution; dividends before/after monthly purchase assumptions.
- DRIP API copy should remain text-identical to frontend `drip.ts` or be replaced by a shared module only after parity and deployment constraints are understood.

### F3-04 — DRIP period and dividend timing are approximations
- Dividend events are aggregated by ex-date month; each month's dividends are credited to shares held before that month's purchase.
- The model uses monthly closing prices and 100-share lots by default, with no tax or transaction fees.
- This is a documented approximation, not a real-world reinvestment ledger. UI labels must continue to disclose assumptions.
- Required fixtures should prove the chosen convention with an ex-date early in the month and an ex-date late in the month, including the previous month's holding.

### F3-05 — Dividend calendar is deliberately approximate
File: `src/web/lib/kalender.ts`
- Cum and recording dates are shifted by one business day around ex-date, and payment is estimated 14 calendar days after recording; only weekends are excluded.
- Public holidays and official issuer schedules are not loaded in this function.
- This must remain labelled as an estimate and must not be represented as official schedule.
- Required tests: Friday/Monday boundaries, holidays (to document limitation), month/year boundary, leap day, malformed ISO date.

### F3-06 — SQP-ID valuation input guards need explicit boundary coverage
File: `src/web/lib/sqp.ts`
- `nilaiWajarDdm()` guards `Ke <= g`, but does not validate negative DPS, non-finite inputs, or percentages outside reasonable ranges.
- `nilaiWajarArusKas()` and `imbalHasilTahunan()` do not validate negative/zero prices, EPS, payout, PER, growth, or invalid N; numerical edge cases need fixtures.
- `marginOfSafety()` only special-cases FV exactly zero; non-finite values propagate.
- `modalDibutuhkan()` only guards yield <= 0; a tax assumption >=100% or non-finite values can produce invalid results.
- `nilaiAkhirSetoran()` and `setoranDibutuhkan()` do not guard negative months or rates <= -1200% per year, which can produce invalid growth factors.
- These are boundary-validation findings, not evidence that ordinary valid inputs are currently miscalculated.

### F3-07 — Gate decision thresholds must be regression-locked
File: `src/web/lib/sqp.ts`
- `keputusan()` has ordering-sensitive gates: score <40; all automatic gates; full window; confidence-based MOS minimum; bucket-specific IRR; then buy-zone and score/MOS thresholds.
- Small refactors can change outcomes at exact thresholds (40, 60, 80, MOS 15/25/35, IRR=Ke, IRR=Ke+3, IRRbear=SBN, zone reached).
- Required fixtures must cover values immediately below, exactly at, and immediately above each threshold. Keep the current SQP-ID decision protocol unchanged until expected outputs are approved.

## Existing assumptions preserved
- 4-year evaluator window is the recorded user-approved deviation in the current code comments.
- Ke base 12.785% and SBN baseline 7.785% remain unchanged.
- The 10% dividend-tax assumption in the SQP framework remains labelled as an assumption requiring verification.
- No Yahoo-derived data is promoted to verified audited XBRL data.
- No recommendation, BUY/SELL decision, or portfolio advice is inferred from these static findings.

## Tests actually performed
- Retrieved and read the listed source files from GitHub main.
- Inspected formulas, guard clauses, assumptions, and data-flow construction.
- Compared the API embedded SQP gate evaluator with frontend `gates.ts` in Phase 2; exact source parity was confirmed.
- No code execution or automated tests were performed.

## Not performed / blocked
- Vite production build.
- TypeScript check.
- Unit tests, property tests, or browser tests.
- Transaction-level portfolio reconciliation against Turso.
- API validation in a disposable database.
- Comparison of expected outputs against the full current SQP-ID master brief.

## Next required phase
1. Establish an isolated runner attached to the correct Vercel project or an approved CI environment. The connected Vercel account context currently exposes only `banafsha-learning-adventure`, not `idx-ui`; user screenshot confirms IDX-UI exists, but API access to its project/deployment returns 404/403.
2. Run clean dependency install, Vite build, and a TypeScript check against the exact main SHA.
3. Create isolated calculation fixtures from the findings above and compare expected outputs with the current master brief.
4. Only after tests are approved, implement narrowly scoped validation fixes and rerun regression tests.
