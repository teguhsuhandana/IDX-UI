# IDX-UI XBRL Integration Plan

Status: design/audit only. This branch is intentionally isolated from `main`.
Baseline: `main` commit `643dd744cf4816d9e8ba67a465e6e65bf2c92269` (2026-12-30).

## Non-negotiable preservation rules

1. Do not redesign or replace the existing dashboard, navigation, portfolio, SQP-ID framework, valuation logic, or user-facing workflows as part of XBRL ingestion.
2. Do not change or rename existing tables `fund_tahunan`, `fund_dividen`, `portfolios`, `gerbang_manual`, or their existing API contracts.
3. Do not let the scheduled Yahoo Finance updater overwrite XBRL facts, and do not silently substitute one source for another.
4. Do not write to production Turso or deploy while ingestion is being developed and validated.
5. Keep all XBRL changes additive, isolated, reversible, and reviewable through a pull request.

## Verified current-state findings

- `update_fundamental.py` downloads annual statements and dividends from yfinance and upserts annual values into `fund_tahunan`.
- `.github/workflows/update_fundamental.yml` runs that updater on schedule and manually.
- `/api/fundamental` reads `fund_tahunan` and labels the source as yfinance (secondary/unverified).
- The current generic annual table does not preserve the original XBRL concept, namespace, context, dimensions, unit, source archive, or taxonomy version.
- The XBRL CSV prototype contains 332 issuer-year rows for 50 issuers (2018–2024), but is not proven to be loaded by the application.
- IDX taxonomy uses distinct entry points for general, property, infrastructure, financial & sharia, securities, insurance, collective investment, and financing. Sector-specific mapping is mandatory.

## Proposed additive data model

### 1. xbrl_documents
One row per source filing/archive:
- document_id (stable hash)
- issuer_code, fiscal_year, fiscal_period
- filing_date, report_date, source_filename, source_sha256
- taxonomy_namespace, taxonomy_version
- consolidation_scope, amendment/status, imported_at

### 2. xbrl_facts
One row per fact, preserving source semantics:
- document_id, issuer_code
- concept_qname (namespace + local name)
- raw_value, numeric_value, lexical_value
- unit_ref, currency, decimals, precision
- context_id, period_type, start_date, end_date, instant_date
- dimensions_json, is_consolidated, source_locator
- duplicate_group/status

Do not collapse facts to one issuer-year metric during raw ingestion. Preserve duplicates and contexts until deterministic selection rules are applied.

### 3. xbrl_metric_mappings
Versioned mapping rules:
- taxonomy_version, sector/industry, normalized_metric
- concept_qname, context/period selector, dimension selector
- aggregation rule, sign rule, unit/currency rule
- priority, valid_from/to, rationale, reviewer/status

### 4. xbrl_metric_values
Normalized output with traceability:
- issuer_code, fiscal_year, normalized_metric
- value, currency, scale/unit
- mapping_version, source_document_id, source_fact_ids
- quality_status, reconciliation_delta, reviewed_at

## Required extraction rules

- Separate instant facts (balance sheet) from duration facts (income statement and cash flow).
- For duration facts, require the intended fiscal-year start/end period; do not accept quarterly/YTD facts as annual without an explicit transformation.
- Exclude dimensional facts from consolidated totals unless the mapping explicitly requests a dimension breakdown.
- Never sum a parent total with its child components.
- Preserve original currency and unit; never infer IDR/USD from issuer identity.
- Select amended/restated filings using filing metadata and source hash, not whichever ZIP happens to be encountered first.
- Resolve duplicate facts using context, dimensions, unit, decimals, and taxonomy relationships; never arbitrary first-match.
- Missing, not applicable, zero, and parse failure must remain distinct states.
- IPO-year coverage must be annotated; pre-IPO years are not automatically errors.

## Sector mapping and validation order

1. General/non-financial issuers.
2. Banks: interest & sharia income, interest expense, net interest income, fee/commission income, other operating income, and reported operating income; keep reported totals distinct from detailed note disclosures.
3. Financing/multifinance: consumer financing, lease, sharia financing, finance income/costs, recoveries, administration, and reported total income. Do not add components until taxonomy calculation/presentation relationships are checked.
4. Insurance and securities: separate mapping; do not reuse bank/general mappings.

Initial reconciliation cases:
- ADRO: SalesAndRevenue USD 2.078689bn; product and service dimensions reconcile to the reported total and must not be double-counted.
- BBCA: TotalInterestAndShariaIncome Rp94.796tn matched to annual report; OtherOperatingIncome candidate Rp23.150tn does not reconcile to reported operating income Rp26.042tn and must remain PARTIAL/CONFLICT until mapped.
- BBRI: InterestIncome Rp199.266tn matched to reported total interest and sharia income; OtherOperatingIncome candidate Rp5.325tn does not reconcile to reported other operating income Rp53.948tn and must not be used as the total.
- BFIN: reported 2024 total income Rp6.335070tn is the reconciliation target. Candidate XBRL facts overlap in meaning and require parent/child and presentation-linkbase checks before aggregation.

## Quality gates before application use

A metric can be promoted to VERIFIED only when:
1. Source document and issuer/year are identified and hash recorded.
2. Period type and dates match the fiscal-year definition.
3. Unit, scale, and currency are confirmed.
4. Consolidation scope is confirmed.
5. Dimensions and duplicate selection are resolved.
6. The mapped value reconciles to the audited financial statement within a documented tolerance.
7. Mapping rule and reviewer evidence are stored.

Statuses: VERIFIED, PARTIAL, CONFLICT, MISSING, NOT_APPLICABLE, PARSE_ERROR.

## Rollout plan

Phase A — offline parser and raw fact store; no production credentials.
Phase B — sector mappings and reconciliation test fixtures for the initial issuers.
Phase C — all 50 issuers, year coverage, IPO metadata, duplicate/amendment audit.
Phase D — read-only API endpoint behind a feature flag; existing API response remains backward-compatible.
Phase E — UI displays source/status/provenance; do not change dashboard layout without a separate approved design.
Phase F — staging validation, rollback test, explicit approval, then production rollout.

## Explicitly out of scope

- Replacing Yahoo Finance updater.
- Rewriting the database or existing tables.
- Reworking SQP-ID rules or valuation formulas.
- Redesigning the dashboard/navigation.
- Production import, secrets changes, or deployment.
