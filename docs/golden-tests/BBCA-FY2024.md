# Golden test: BBCA FY2024 official-report reconciliation

## Purpose and status

This is the first official-report reference fixture for the SQP-ID data contract. It establishes a controlled target for comparing the user's IDX XBRL extraction with audited source documents. It is **not** proof that the local `BBCA_2024.zip` XBRL instance has already been reconciled; the ZIP's raw facts and contexts still need to be compared against this fixture.

## Source authority and period

- Issuer: PT Bank Central Asia Tbk (BBCA).
- Fiscal period: 1 January–31 December 2024; balance-sheet date 31 December 2024.
- Currency/unit: IDR, amounts in millions of rupiah unless stated otherwise.
- Basis: consolidated, audited.
- Audited statements: [BCA audited financial statements FY2024](https://pustaka.bca.co.id/-/media/Feature/Report/File/S8/Laporan-Diaudit/2025/20250123-audited-financial-statements-bca-1224-indo.pdf).
- Annual report: [BCA Annual Report 2024](https://pustaka.bca.co.id/-/media/Feature/Report/File/S8/Laporan-Tahunan/2025/20250306-BCA-AR-2024-ID.pdf).

The audited financial statements identify the reporting entity as BCA and subsidiaries and the auditor gives an unmodified opinion. The annual report's financial highlights explicitly state five-year financial data are audited and consolidated.

## FY2024 values to reconcile

| Field | Official value | Source interpretation |
|---|---:|---|
| Total assets | 1,449,301,328 | Consolidated, IDR million |
| Total liabilities | 1,177,403,108 | Consolidated, IDR million |\n| Temporary syirkah funds | 9,063,133 | Consolidated, IDR million |\n| Total liabilities + temporary syirkah funds | 1,186,466,241 | Consolidated, IDR million |
| Total equity | 262,835,087 | Consolidated, IDR million |
| Equity attributable to parent | 262,640,621 | Consolidated, IDR million |
| Net income total | 54,851,274 | Consolidated, IDR million |
| Net income attributable to parent | 54,836,305 | Consolidated, IDR million |
| Net cash from operating activities | 53,820,229 | Consolidated, IDR million |
| Cash and cash equivalents | 85,482,530 | Consolidated, IDR million |
| Issued and fully paid shares | 123,275,050,000 | Shares, not IDR million |

Do not collapse parent-attributable profit into total net income, or parent equity into total equity. The SQP bank minimum dataset requires parent profit and parent equity for the relevant ratios.

## Bank-specific metrics

The annual report highlights FY2024 ROE 24.6%, NIM 5.8%, gross NPL 1.8%, net NPL 0.6%, and LDR 78.4%.

**CAR needs a scope reconciliation before use:** the report's highlights show 29.4%, while a narrative paragraph states consolidated CAR 29.1%. Store both source observations and their scope/page references; do not silently select one. Cost of Credit is left null in the fixture because the 0.3% found in the report is a 2025 target, not confirmed FY2024 actual.

Bank-specific valuation and gate logic must not require non-bank FCF/EBITDA leverage fields as substitutes for NIM, CAR, NPL, LDR, and Cost of Credit. The bank minimum data set in the EIS also requires DPS history/payout, price and SBN.

## XBRL mapping assertions

- Parent profit must map from `ProfitLossAttributableToOwnersOfParent`, not generic `ProfitLoss`.
- Parent equity must map from `EquityAttributableToOwnersOfParent`, not generic total `Equity`.
- Operating cash flow should map from the operating cash-flow total fact, with period context matching FY2024.
- Every extracted fact must retain contextRef, period start/end (or instant), unitRef, decimals, source ZIP/member, and exact QName.
- Reject facts with wrong entity, period, unit, or reporting scope. Do not sum duplicate facts across contexts.

## Remaining validation work

1. Compare `BBCA_2024.zip` raw XBRL facts to this fixture and preserve raw QName/context/unit.
2. Reconcile FY2023 comparative values and at least FY2020–FY2024 annual history.
3. Reconcile bank metrics (CAR scope, NIM, NPL, LDR, Cost of Credit) to the correct regulatory/financial statement disclosure.
4. Reconcile dividend DPS by fiscal year, ex-date, stock split adjustment and source.
5. Only after the sample passes, generalize the parser and the sector data contracts.

Fixture: `tests/fixtures/bbca_fy2024_official.json`.
