import test from 'node:test'
import assert from 'node:assert/strict'
import { assessAnnualDataQuality, findDuplicateFiscalYears, type AnnualFundamentalRecord } from '../src/web/lib/dataQuality.ts'

function record(overrides: Partial<AnnualFundamentalRecord> = {}): AnnualFundamentalRecord {
  return {
    kode: 'BBCA',
    tahun: 2025,
    periode_akhir: '2025-12-31',
    sumber: 'yfinance',
    sumber_ref: 'provider:BBCA:2025',
    diambil: '2026-12-31T00:00:00Z',
    mata_uang: 'IDR',
    skala: 1,
    basis_laporan: 'KONSOLIDASI',
    status_audit: 'AUDITED',
    line_item_map: { laba_bersih: 'Net Income' },
    validasi: { laba_bersih: 'OK' },
    values: { laba_bersih: 100 },
    ...overrides,
  }
}

test('complete record and mapped finite required value are COMPLETE', () => {
  assert.equal(assessAnnualDataQuality(record(), ['laba_bersih']).status, 'COMPLETE')
})

test('missing required value is PARTIAL, never treated as zero', () => {
  const q = assessAnnualDataQuality(record({ values: { laba_bersih: null } }), ['laba_bersih'])
  assert.equal(q.status, 'PARTIAL')
  assert.equal(q.fields[0]?.state, 'MISSING_SOURCE')
})

test('missing field validation status is not silently accepted as OK', () => {
  const q = assessAnnualDataQuality(record({ validasi: {} }), ['laba_bersih'])
  assert.equal(q.status, 'PARTIAL')
  assert.equal(q.fields[0]?.state, 'MISSING_SOURCE')
})

test('non-finite value is INVALID_NUMBER', () => {
  const q = assessAnnualDataQuality(record({ values: { laba_bersih: Number.NaN } }), ['laba_bersih'])
  assert.equal(q.fields[0]?.state, 'INVALID_NUMBER')
})

test('unmapped source row is not accepted as complete', () => {
  const q = assessAnnualDataQuality(record({ line_item_map: {} }), ['laba_bersih'])
  assert.equal(q.fields[0]?.state, 'UNMAPPED')
})

test('unknown currency scale or statement basis is UNUSABLE', () => {
  const q = assessAnnualDataQuality(record({ mata_uang: null, skala: null, basis_laporan: 'TIDAK_DIKETAHUI' }), ['laba_bersih'])
  assert.equal(q.status, 'UNUSABLE')
})

test('invalid fiscal date is UNUSABLE', () => {
  const q = assessAnnualDataQuality(record({ periode_akhir: '2025-02-30' }), ['laba_bersih'])
  assert.equal(q.status, 'UNUSABLE')
})

test('restated financial statement requires review', () => {
  const q = assessAnnualDataQuality(record({ status_audit: 'RESTATED' }), ['laba_bersih'])
  assert.equal(q.status, 'PARTIAL')
  assert.ok(q.issues.some((x) => x.includes('disajikan ulang')))
})

test('duplicate fiscal years are returned once in sorted order', () => {
  assert.deepEqual(findDuplicateFiscalYears([{ tahun: 2024 }, { tahun: 2023 }, { tahun: 2024 }, { tahun: 2023 }]), [2023, 2024])
})

import { assessBankMetricsQuality } from '../src/web/lib/dataQuality.ts'

test('bank metrics are complete only with every sector metric and source label', () => {
  const fields = ['net_income_parent', 'parent_equity', 'roe_pct', 'nim_pct', 'npl_gross_pct', 'car_pct', 'ldr_pct', 'cost_of_credit_pct']
  const metrics = Object.fromEntries(fields.map((field, index) => [field, index + 1]))
  const line_item_map = Object.fromEntries(fields.map((field) => [field, `Official report: ${field}`]))
  const validasi = Object.fromEntries(fields.map((field) => [field, 'OK']))
  const result = assessBankMetricsQuality({
    kode: 'BBCA', tahun: 2024, sumber_ref: 'BCA AR FY2024 p. 20',
    basis_laporan: 'KONSOLIDASI', status_audit: 'AUDITED',
    metrics, line_item_map, validasi
  })
  assert.equal(result.status, 'COMPLETE')
})

test('bank metrics remain partial when CAR scope or Cost of Credit is unresolved', () => {
  const fields = ['net_income_parent', 'parent_equity', 'roe_pct', 'nim_pct', 'npl_gross_pct', 'car_pct', 'ldr_pct', 'cost_of_credit_pct']
  const metrics = Object.fromEntries(fields.map((field) => [field, field === 'car_pct' || field === 'cost_of_credit_pct' ? null : 1]))
  const line_item_map = Object.fromEntries(fields.map((field) => [field, `Official report: ${field}`]))
  const validasi = Object.fromEntries(fields.map((field) => [field, field === 'car_pct' || field === 'cost_of_credit_pct' ? 'MISSING_SOURCE' : 'OK']))
  const result = assessBankMetricsQuality({
    kode: 'BBCA', tahun: 2024, sumber_ref: 'BCA AR FY2024',
    basis_laporan: 'KONSOLIDASI', status_audit: 'AUDITED',
    metrics, line_item_map, validasi
  })
  assert.equal(result.status, 'PARTIAL')
  assert.ok(result.issues.some((issue) => issue.includes('car_pct')))
  assert.ok(result.issues.some((issue) => issue.includes('cost_of_credit_pct')))
})

test('bank metrics with unknown reporting basis are unusable', () => {
  const result = assessBankMetricsQuality({
    kode: 'BBCA', tahun: 2024, sumber_ref: 'BCA AR FY2024',
    basis_laporan: 'TIDAK_DIKETAHUI', status_audit: 'AUDITED',
    metrics: {}, line_item_map: {}, validasi: {}
  })
  assert.equal(result.status, 'UNUSABLE')
})
