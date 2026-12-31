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
