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
