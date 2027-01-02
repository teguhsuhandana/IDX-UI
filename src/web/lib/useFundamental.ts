import { useEffect, useState } from 'react'
import type { Tahunan, Dividen, Manual } from './gates'

export interface FundamentalQualityRow {
  tahun: number
  periodeAkhir: string | null
  mataUang: string | null
  skala: number | null
  basisLaporan: string
  statusAudit: string
  sumberRef: string | null
  lineItemMap: Record<string, string | null>
  validasi: Record<string, string>
  diperbarui: string | null
}

export interface FundamentalDividendQualityRow {
  tanggal: string
  adjustmentBasis: string
  corporateActionRef: string | null
  sumberRef: string | null
  validasi: Record<string, string>
  diperbarui: string | null
}

export interface BankMetricsQualityRow {
  tahun: number
  metrics: Record<string, number | null>
  lineItemMap: Record<string, string | null>
  sumberRef: string | null
  basisLaporan: string
  statusAudit: string
  validasi: Record<string, string>
  diperbarui: string | null
}

export interface FundamentalResponse {
  tahunan: Tahunan[]
  dividen: Dividen[]
  manual: Manual | null
  dataQuality: FundamentalQualityRow[]
  dividendQuality: FundamentalDividendQualityRow[]
  bankMetricsQuality: BankMetricsQualityRow[]
  dataQualityStatus: 'METADATA_AVAILABLE' | 'LEGACY_UNVERIFIED'
}

function finiteOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function validateResponse(j: any): FundamentalResponse {
  if (!j || !Array.isArray(j.tahunan) || !Array.isArray(j.dividen)) {
    throw new Error('Format data fundamental dari server tidak valid')
  }
  const years = new Set<number>()
  const tahunan: Tahunan[] = j.tahunan.map((r: any) => {
    const tahun = Number(r.tahun)
    if (!Number.isInteger(tahun) || tahun < 1900 || tahun > 2200 || years.has(tahun)) {
      throw new Error('Tahun fundamental tidak valid atau duplikat')
    }
    years.add(tahun)
    return {
      tahun,
      pendapatan: finiteOrNull(r.pendapatan),
      laba_bersih: finiteOrNull(r.laba_bersih),
      ebit: finiteOrNull(r.ebit),
      dna: finiteOrNull(r.dna),
      ebitda: finiteOrNull(r.ebitda),
      cfo: finiteOrNull(r.cfo),
      capex: finiteOrNull(r.capex),
      ekuitas: finiteOrNull(r.ekuitas),
      utang: finiteOrNull(r.utang),
      kas: finiteOrNull(r.kas),
      saham: finiteOrNull(r.saham)
    }
  })
  const dividen: Dividen[] = j.dividen.map((r: any) => {
    const jumlah = finiteOrNull(r.jumlah)
    if (typeof r.tanggal !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.tanggal) || jumlah === null) {
      throw new Error('Riwayat dividen mengandung tanggal atau angka tidak valid')
    }
    return { tanggal: r.tanggal, jumlah }
  })
  const dataQuality: FundamentalQualityRow[] = Array.isArray(j.dataQuality)
    ? j.dataQuality.map((q: any) => ({
        tahun: Number(q.tahun),
        periodeAkhir: q.periodeAkhir ?? null,
        mataUang: q.mataUang ?? null,
        skala: finiteOrNull(q.skala),
        basisLaporan: String(q.basisLaporan ?? 'TIDAK_DIKETAHUI'),
        statusAudit: String(q.statusAudit ?? 'UNKNOWN'),
        sumberRef: q.sumberRef ?? null,
        lineItemMap: q.lineItemMap && typeof q.lineItemMap === 'object' ? q.lineItemMap : {},
        validasi: q.validasi && typeof q.validasi === 'object' ? q.validasi : {},
        diperbarui: q.diperbarui ?? null
      }))
    : []
  const dividendQuality: FundamentalDividendQualityRow[] = Array.isArray(j.dividendQuality)
    ? j.dividendQuality.map((q: any) => ({
        tanggal: String(q.tanggal ?? ''),
        adjustmentBasis: String(q.adjustmentBasis ?? 'UNKNOWN'),
        corporateActionRef: q.corporateActionRef ?? null,
        sumberRef: q.sumberRef ?? null,
        validasi: q.validasi && typeof q.validasi === 'object' ? q.validasi : {},
        diperbarui: q.diperbarui ?? null
      }))
    : []
  return {
    tahunan,
    dividen,
    manual: j.manual ?? null,
    dataQuality,
    dividendQuality,
    bankMetricsQuality: Array.isArray(j.bankMetricsQuality) ? j.bankMetricsQuality.map((q: any) => ({
      tahun: Number(q.tahun), metrics: q.metrics && typeof q.metrics === 'object' ? q.metrics : {},
      lineItemMap: q.lineItemMap && typeof q.lineItemMap === 'object' ? q.lineItemMap : {},
      sumberRef: q.sumberRef ?? null, basisLaporan: String(q.basisLaporan ?? 'TIDAK_DIKETAHUI'),
      statusAudit: String(q.statusAudit ?? 'UNKNOWN'), validasi: q.validasi && typeof q.validasi === 'object' ? q.validasi : {},
      diperbarui: q.diperbarui ?? null
    })) : [],
    dataQualityStatus: j.dataQualityStatus === 'METADATA_AVAILABLE' ? 'METADATA_AVAILABLE' : 'LEGACY_UNVERIFIED'
  }
}

export function useFundamental(kode: string) {
  const [tick, setTick] = useState(0)
  const [data, setData] = useState<FundamentalResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (!kode) return
    const controller = new AbortController()
    setLoading(true); setError(null); setData(null)
    fetch(`/api/fundamental?code=${encodeURIComponent(kode)}`, { signal: controller.signal })
      .then(async (r) => {
        const j = await r.json()
        if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`)
        return validateResponse(j)
      })
      .then(setData)
      .catch((e: unknown) => {
        if (e instanceof Error && e.name === 'AbortError') return
        setError(e instanceof Error ? e.message : 'Gagal')
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [kode, tick])
  const reload = () => setTick((n) => n + 1)
  return { data, error, loading, reload }
}

/** One shared policy for detail/check pages: no financial verdict without complete annual and dividend lineage. */
export function hasCompleteFundamentalLineage(data: FundamentalResponse | null, bank = false): boolean {
  if (!data || data.dataQualityStatus !== 'METADATA_AVAILABLE') return false
  const required = bank
    ? ['laba_bersih', 'ekuitas', 'saham']
    : ['laba_bersih', 'ebit', 'dna', 'cfo', 'capex', 'ekuitas', 'utang', 'kas', 'saham']
  const annualWindow = [...data.tahunan].sort((a, b) => a.tahun - b.tahun).slice(-4)
  if (annualWindow.length !== 4) return false
  const qualityByYear = new Map(data.dataQuality.map((q) => [q.tahun, q] as const))
  const annualComplete = annualWindow.every((row) => {
    const q = qualityByYear.get(row.tahun)
    return !!q && !!q.periodeAkhir && !!q.mataUang && !!q.skala && q.skala > 0
      && q.basisLaporan !== 'TIDAK_DIKETAHUI'
      && ['AUDITED', 'UNAUDITED'].includes(q.statusAudit)
      && !!q.sumberRef
      && required.every((field) => !!q.lineItemMap[field] && q.validasi[field] === 'OK')
  })
  if (!annualComplete) return false
  if (bank) {
    const requiredBankMetrics = ['net_income_parent', 'parent_equity', 'roe_pct', 'nim_pct', 'npl_gross_pct', 'car_pct', 'ldr_pct', 'cost_of_credit_pct']
    const bankByYear = new Map(data.bankMetricsQuality.map((q) => [q.tahun, q] as const))
    const bankComplete = annualWindow.every((row) => {
      const q = bankByYear.get(row.tahun)
      return !!q && !!q.sumberRef && q.basisLaporan !== 'TIDAK_DIKETAHUI'
        && ['AUDITED', 'UNAUDITED'].includes(q.statusAudit)
        && requiredBankMetrics.every((field) => q.metrics[field] !== null && Number.isFinite(Number(q.metrics[field])) && !!q.lineItemMap[field] && q.validasi[field] === 'OK')
    })
    if (!bankComplete) return false
  }
  const dividendsInWindow = data.dividen.filter((d) => annualWindow.some((y) => d.tanggal.slice(0, 4) === String(y.tahun)))
  const qualityByDate = new Map(data.dividendQuality.map((q) => [q.tanggal, q] as const))
  return dividendsInWindow.every((d) => {
    const q = qualityByDate.get(d.tanggal)
    return !!q && q.adjustmentBasis !== 'UNKNOWN' && !!q.sumberRef && q.validasi.jumlah === 'OK'
  })
}

/** Return validated ROE from the latest annual bank-specific disclosure, if available. */
export function getLatestBankRoe(data: FundamentalResponse | null): number | null {
  if (!data) return null
  const latestYear = Math.max(...data.tahunan.map((row) => row.tahun))
  if (!Number.isFinite(latestYear)) return null
  const row = data.bankMetricsQuality.find((item) => item.tahun === latestYear)
  const value = Number(row?.metrics.roe_pct)
  return row?.validasi.roe_pct === 'OK' && !!row.lineItemMap.roe_pct && Number.isFinite(value) ? value : null
}
