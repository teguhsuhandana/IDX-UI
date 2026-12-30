import type { Holding } from './api'

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
export const avg = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0)

// Perkiraan dividen per bulan: total dividen setahun dibagi rata ke bulan pembayaran (data 12 bulan terakhir).
export function monthlyProjection(holdings: Holding[]): number[] {
  const out: number[] = Array(12).fill(0)
  for (const h of holdings) {
    const months = h.divMonths.filter((m) => m >= 1 && m <= 12)
    if (months.length === 0) continue
    const per = h.estDivYear / months.length
    for (const m of months) out[m - 1] += per
  }
  return out
}

export function median(xs: number[]): number {
  if (xs.length === 0) return NaN
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}

// Batas wajar untuk statistik sektor. Nilai di luar ini dibuang dari median (tidak dihapus dari tabel).
export const WAJAR = {
  per: (x: number) => x > 0 && x <= 100,
  pbv: (x: number) => x > 0 && x <= 20,
  roe: (x: number) => x > -100 && x <= 100,
  yld: (x: number) => x >= 0 && x <= 30
}
