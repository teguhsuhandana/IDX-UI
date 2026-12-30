// Perhitungan portofolio: nilai, yield, ROI, XIRR, mesin pasif. Pure functions.
import type { Holding, RiwayatDividen } from './api'
import { sum } from './calc'

const HARI_PER_TAHUN = 365

/** XIRR: laju tahunan r sehingga jumlah arus kas / (1+r)^(t tahun) = 0. Bisection. NaN bila tidak ketemu. */
export function xirr(arus: { tanggal: string; nilai: number }[]): number {
  const valid = arus.filter((a) => a.tanggal && Number.isFinite(a.nilai))
  if (valid.length < 2) return NaN
  const t0 = Date.parse(valid.reduce((m, a) => (a.tanggal < m ? a.tanggal : m), valid[0]!.tanggal))
  const f = (r: number) =>
    valid.reduce((acc, a) => {
      const t = (Date.parse(a.tanggal) - t0) / (HARI_PER_TAHUN * 86400000)
      return acc + a.nilai / Math.pow(1 + r, t)
    }, 0)
  let lo = -0.99, hi = 10
  let flo = f(lo), fhi = f(hi)
  if (flo * fhi > 0) return NaN
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2
    const fm = f(mid)
    if (flo * fm <= 0) { hi = mid; fhi = fm } else { lo = mid; flo = fm }
  }
  return ((lo + hi) / 2) * 100
}

export function ringkasan(h: Holding[], riwayat: RiwayatDividen[], hariIni: string) {
  const mv = sum(h.map((x) => x.marketValue))
  const cost = sum(h.map((x) => x.costBasis))
  const est = sum(h.map((x) => x.estDivYear))
  const diterima = sum(h.map((x) => x.dividenDiterima))
  const gain = mv - cost
  const roi = cost > 0 ? ((gain + diterima) / cost) * 100 : 0
  const arus = [
    ...h.filter((x) => x.buyDate).map((x) => ({ tanggal: x.buyDate, nilai: -x.costBasis })),
    ...riwayat.map((r) => ({ tanggal: r.tanggal, nilai: r.nilai })),
    { tanggal: hariIni, nilai: mv }
  ]
  return {
    mv, cost, est, diterima, gain,
    gainPct: cost > 0 ? (gain / cost) * 100 : 0,
    roi,
    xirr: xirr(arus),
    yieldPasar: mv > 0 ? (est / mv) * 100 : 0,
    yieldCost: cost > 0 ? (est / cost) * 100 : 0,
    perBulan: est / 12,
    perHari: est / HARI_PER_TAHUN,
    perJam: est / (HARI_PER_TAHUN * 24),
    perMenit: est / (HARI_PER_TAHUN * 24 * 60),
    drawdownModal: cost > 0 ? Math.min(0, (gain / cost) * 100) : 0
  }
}

/** Indeks konsentrasi Herfindahl (0-10.000). Di bawah 1.500 dianggap tersebar. */
export function hhi(bobot: number[]): number {
  return bobot.reduce((a, w) => a + w * w, 0) * 10000
}
