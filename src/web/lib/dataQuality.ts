/**
 * Technical data-quality contract for annual fundamentals.
 * This module classifies source completeness only; it does not score an issuer
 * or apply SQP-ID financial thresholds.
 */

export type FieldState =
  | 'OK'
  | 'MISSING_SOURCE'
  | 'UNMAPPED'
  | 'PERIOD_MISMATCH'
  | 'INVALID_NUMBER'
  | 'UNIT_UNKNOWN'
  | 'BASIS_UNKNOWN'
  | 'RESTATEMENT_REVIEW'

export type CompletenessStatus = 'COMPLETE' | 'PARTIAL' | 'UNUSABLE'

export interface AnnualFundamentalRecord {
  kode: string
  tahun: number
  periode_akhir: string | null
  sumber: string | null
  sumber_ref: string | null
  diambil: string | null
  mata_uang: string | null
  skala: number | null
  basis_laporan: 'KONSOLIDASI' | 'INDUK' | 'TIDAK_DIKETAHUI' | null
  status_audit: 'AUDITED' | 'UNAUDITED' | 'RESTATED' | 'UNKNOWN' | null
  line_item_map: Record<string, string | null> | null
  validasi: Record<string, FieldState> | null
  values: Record<string, number | null>
}

export interface FieldQuality {
  field: string
  state: FieldState
  reason: string
  sourceLabel: string | null
}

export interface AnnualDataQuality {
  status: CompletenessStatus
  kode: string
  tahun: number
  issues: string[]
  fields: FieldQuality[]
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const REQUIRED_PROVENANCE = ['sumber', 'diambil'] as const

function validDate(value: string | null): boolean {
  if (!value || !ISO_DATE.test(value)) return false
  const d = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value
}

/**
 * Required fields are supplied by the caller for each calculation.
 * Unknown units or statement basis prevent safe use, not an issuer pass/fail.
 */
export function assessAnnualDataQuality(
  record: AnnualFundamentalRecord,
  requiredFields: string[],
): AnnualDataQuality {
  const issues: string[] = []
  const fields: FieldQuality[] = []
  let unusable = false

  if (!/^[A-Z]{3,5}$/.test(record.kode)) issues.push('Kode emiten tidak valid')
  if (!Number.isInteger(record.tahun) || record.tahun < 1900 || record.tahun > 2200) {
    issues.push('Tahun fiskal tidak valid')
  }
  if (!validDate(record.periode_akhir)) {
    issues.push('Tanggal akhir periode tidak valid atau tidak tersedia')
    unusable = true
  }
  for (const key of REQUIRED_PROVENANCE) {
    if (!record[key]) issues.push(`Metadata sumber ${key} tidak tersedia`)
  }
  if (!record.sumber_ref) issues.push('Referensi sumber tidak tersedia')
  if (!record.mata_uang || !record.skala || !Number.isFinite(record.skala) || record.skala <= 0) {
    issues.push('Mata uang atau skala angka tidak diketahui')
    unusable = true
  }
  if (!record.basis_laporan || record.basis_laporan === 'TIDAK_DIKETAHUI') {
    issues.push('Basis laporan tidak diketahui')
    unusable = true
  }
  if (!record.status_audit || record.status_audit === 'UNKNOWN') {
    issues.push('Status audit belum diketahui')
  }
  if (record.status_audit === 'RESTATED') {
    issues.push('Laporan disajikan ulang dan perlu rekonsiliasi')
  }

  for (const field of requiredFields) {
    const value = record.values[field]
    const label = record.line_item_map?.[field] ?? null
    let state: FieldState = 'OK'
    let reason = 'Nilai numerik tersedia dan valid'

    if (value === null || value === undefined) {
      state = 'MISSING_SOURCE'
      reason = 'Nilai tidak tersedia dari sumber'
    } else if (typeof value !== 'number' || !Number.isFinite(value)) {
      state = 'INVALID_NUMBER'
      reason = 'Nilai bukan angka finite'
    } else if (!label) {
      state = 'UNMAPPED'
      reason = 'Label baris sumber tidak tercatat'
    } else if (record.validasi?.[field] !== 'OK') {
      state = record.validasi?.[field] ?? 'MISSING_SOURCE'
      reason = record.validasi?.[field]
        ? `Validasi sumber: ${state}`
        : 'Status validasi sumber tidak tercatat'
    }

    if (state !== 'OK') issues.push(`${field}: ${reason}`)
    fields.push({ field, state, reason, sourceLabel: label })
  }

  const hasFieldIssue = fields.some((f) => f.state !== 'OK')
  const hasMetadataIssue = issues.length > 0
  const status: CompletenessStatus = unusable
    ? 'UNUSABLE'
    : hasFieldIssue || hasMetadataIssue
      ? 'PARTIAL'
      : 'COMPLETE'

  return { status, kode: record.kode, tahun: record.tahun, issues, fields }
}

/** Reject duplicate fiscal years instead of silently choosing one record. */
export function findDuplicateFiscalYears(records: Array<Pick<AnnualFundamentalRecord, 'tahun'>>): number[] {
  const seen = new Set<number>()
  const duplicates = new Set<number>()
  for (const row of records) {
    if (seen.has(row.tahun)) duplicates.add(row.tahun)
    seen.add(row.tahun)
  }
  return [...duplicates].sort((a, b) => a - b)
}

export interface BankMetricsRecord {
  kode: string
  tahun: number
  sumber_ref: string | null
  basis_laporan: string | null
  status_audit: string | null
  metrics: Record<string, number | null>
  line_item_map: Record<string, string | null>
  validasi: Record<string, string>
}

export const REQUIRED_BANK_METRICS = [
  'net_income_parent', 'parent_equity', 'roe_pct', 'nim_pct',
  'npl_gross_pct', 'car_pct', 'ldr_pct', 'cost_of_credit_pct',
] as const

/** Sector-specific bank completeness; does not apply financial thresholds. */
export function assessBankMetricsQuality(record: BankMetricsRecord): AnnualDataQuality {
  const fields: FieldQuality[] = []
  const issues: string[] = []
  let unusable = false
  if (!/^[A-Z]{3,5}$/.test(record.kode)) issues.push('Kode emiten tidak valid')
  if (!Number.isInteger(record.tahun) || record.tahun < 1900 || record.tahun > 2200) issues.push('Tahun fiskal tidak valid')
  if (!record.sumber_ref) issues.push('Referensi sumber metrik bank tidak tersedia')
  if (!record.basis_laporan || record.basis_laporan === 'TIDAK_DIKETAHUI') {
    issues.push('Basis laporan metrik bank tidak diketahui')
    unusable = true
  }
  if (!record.status_audit || record.status_audit === 'UNKNOWN') issues.push('Status audit metrik bank belum diketahui')
  if (record.status_audit === 'RESTATED') issues.push('Metrik berasal dari laporan restated dan perlu rekonsiliasi')
  for (const field of REQUIRED_BANK_METRICS) {
    const value = record.metrics[field]
    const label = record.line_item_map[field] ?? null
    let state: FieldState = 'OK'
    let reason = 'Nilai numerik dan label sumber tersedia'
    if (value === null || value === undefined) {
      state = 'MISSING_SOURCE'
      reason = 'Metrik bank tidak tersedia'
    } else if (typeof value !== 'number' || !Number.isFinite(value)) {
      state = 'INVALID_NUMBER'
      reason = 'Metrik bank bukan angka finite'
    } else if (!label) {
      state = 'UNMAPPED'
      reason = 'Label sumber metrik bank tidak tercatat'
    } else if (record.validasi[field] !== 'OK') {
      state = 'MISSING_SOURCE'
      reason = `Validasi metrik bank belum OK: ${record.validasi[field] ?? 'tidak ada'}`
    }
    if (state !== 'OK') issues.push(`${field}: ${reason}`)
    fields.push({ field, state, reason, sourceLabel: label })
  }
  const hasFieldIssue = fields.some((f) => f.state !== 'OK')
  const status: CompletenessStatus = unusable ? 'UNUSABLE' : hasFieldIssue || issues.length ? 'PARTIAL' : 'COMPLETE'
  return { status, kode: record.kode, tahun: record.tahun, issues, fields }
}
