import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluasiGerbang } from '../src/web/lib/gates.ts'

const tahunan = [2022, 2023, 2024, 2025].map((tahun) => ({
  tahun, pendapatan: 100, laba_bersih: 10, ebit: 12, dna: 2, ebitda: 14,
  cfo: 11, capex: -2, ekuitas: 50, utang: 10, kas: 5, saham: 100
}))

test('incomplete source lineage suppresses all financial pass/fail verdicts', () => {
  const result = evaluasiGerbang({
    tahunan, dividen: [{ tanggal: '2025-06-01', jumlah: 1 }],
    harga: 100, sbnPct: 7.785, dataQualityComplete: false
  })
  assert.equal(result.ember, 'BELUM')
  assert.ok(result.gerbang.length > 0)
  assert.ok(result.gerbang.every((item) => item.status === 'BELUM BISA DIUJI'))
})

test('legacy callers retain existing behavior when no quality flag is supplied', () => {
  const result = evaluasiGerbang({ tahunan, dividen: [], harga: 100, sbnPct: 7.785 })
  assert.ok(result.gerbang.some((item) => item.status !== 'BELUM BISA DIUJI'))
})
