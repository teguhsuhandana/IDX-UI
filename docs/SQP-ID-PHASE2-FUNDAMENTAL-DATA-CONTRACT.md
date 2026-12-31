# SQP-ID Phase 2 — Fundamental Data Contract

Status: implemented on `phase2/fundamental-data-contract`; PR #2 remains draft/unmerged. No production database or methodology thresholds changed.

## 1. Findings verified in `main`

Inspected `update_fundamental.py`, `api/[...route].ts` (`/api/fundamental` and `/api/screener`), `src/web/lib/useFundamental.ts`, `src/web/lib/gates.ts`, and `src/web/lib/sqp.ts`.

1. `fund_tahunan` stores the annual values plus only `sumber` and `diambil`. It does not preserve fiscal-period end, currency, scale/unit, statement basis (consolidated/parent), audit status, restatement status, source line-item name, or source URL/reference.
2. `fund_dividen` has the same limited provenance (`sumber`, `diambil`) and no adjustment basis/corporate-action linkage.
3. The updater reads Yahoo Finance annual statements. Its `ambil()` chooses the first matching Yahoo row label. The selected label is not stored, so the exact mapping cannot be audited later.
4. The updater aligns income statement, balance sheet, and cash-flow columns by the same date key. If a statement does not expose that exact key, the value becomes NULL. The database therefore cannot distinguish “not reported”, “not mapped”, “period mismatch”, and “source fetch failed”.
5. The API converts database values with `Number(v)`, but does not reject Infinity/NaN after conversion in this endpoint. It returns only a generic `sumber` string and silently turns table-query failures into empty arrays.
6. The client hook trusts the response shape and does not validate years, duplicates, numeric finiteness, or provenance before exposing it to the gate engine.
7. Current gate logic consumes the annual figures without a field-level completeness report. A missing value often becomes a gate-specific “BELUM BISA DIUJI”, but there is no single auditable completeness result per issuer/year.

## 2. Required contract (additive; backward-compatible)

Every annual statement record should carry:

| Field | Meaning |
|---|---|
| `kode`, `tahun` | Issuer and fiscal year |
| `periode_akhir` | Exact fiscal period end date |
| `sumber`, `sumber_ref` | Provider and retrievable source/reference |
| `diambil` | UTC retrieval timestamp |
| `mata_uang`, `skala` | Currency and multiplier/unit (e.g. IDR, 1 / thousands / millions) |
| `basis_laporan` | Consolidated, parent-only, or unknown |
| `status_audit` | Audited, unaudited, restated, or unknown |
| `line_item_map` | Exact provider row label selected for each normalized field |
| `validasi` | Field-level state and reason; never silently impute |

Recommended field-level states: `OK`, `MISSING_SOURCE`, `UNMAPPED`, `PERIOD_MISMATCH`, `INVALID_NUMBER`, `UNIT_UNKNOWN`, `BASIS_UNKNOWN`, `RESTATEMENT_REVIEW`.

Dividend records additionally need the corporate-action adjustment basis and event reference so splits, bonus shares, and special dividends can be reconciled with historical share counts and DPS.\n\nBank data uses a separate companion table `fund_bank_metrics_quality`; it must not be forced through the non-bank FCF/EBITDA contract. The required annual bank metrics are parent-attributable net income, parent equity, ROE, NIM, gross NPL, CAR, LDR, and Cost of Credit. Each row carries source reference, reporting basis, audit status, and field-level validation. Until those facts are populated and validated, bank verdicts remain `BELUM BISA DIUJI`.

## 3. Completeness gate behavior

The gate is a data-quality classification, not a financial pass/fail threshold:

- `COMPLETE`: all fields required by the selected calculation are present, finite, period-aligned, and have known units/basis.
- `PARTIAL`: some fields are usable, but at least one required field is missing or unresolved.
- `UNUSABLE`: period, units, currency, or source integrity prevents safe calculation.
- Every field reports its state, source label, period, and reason.
- No missing field is converted to zero, inferred from a neighboring year, or replaced by a market estimate.
- A financial gate may run only when its own required-field set is `COMPLETE`; otherwise return `BELUM BISA DIUJI` and list exact missing fields.

No numerical thresholds or SQP-ID scoring weights are defined here. Those remain blocked until the controlling methodology version (V8.3 versus V8.5) is confirmed.

## 4. Implementation sequence

1. Add a pure TypeScript validator and contract types; test null, NaN/Infinity, duplicate years, invalid dates, mixed currencies/scales, and missing provenance.
2. Add an additive migration for metadata columns/tables. Do not run it against production as part of this phase.
3. Update the Yahoo importer to preserve selected row labels and explicit unknown metadata; do not claim Yahoo data is audited or consolidated unless the source proves it.
4. Extend `/api/fundamental` with a backward-compatible `dataQuality` section; return explicit source/query errors instead of silently disguising them as an empty issuer history.
5. Update the client hook to validate the response before passing it to any financial calculation.
6. Integrate the completeness gate into SQP-ID only after methodology version and required fields per gate are approved.

## 5. Explicit exclusions

- No change to `main`, existing PR #1, production database, secrets, or production deployment.
- No change to SQP-ID weights, thresholds, gate outcomes, WACC, ROIC, or 4-year window. Bank DDM is explicitly held; a bank-specific PBV valuation module is not yet implemented.
- Yahoo Finance remains a secondary, unverified source until reconciled against issuer/IDX filings.
