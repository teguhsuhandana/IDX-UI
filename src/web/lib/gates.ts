// Evaluator gerbang SQP-ID V8.5 dari data tahunan. Pure function: mudah diuji.
// Data yang tidak tersedia = BELUM BISA DIUJI (P5). Tidak pernah diisi dari perkiraan.

export type Status = 'LOLOS' | 'GAGAL' | 'BELUM BISA DIUJI'
export interface Tahunan {
  tahun: number
  pendapatan: number | null; laba_bersih: number | null; ebit: number | null; dna: number | null
  ebitda: number | null; cfo: number | null; capex: number | null; ekuitas: number | null
  utang: number | null; kas: number | null; saham: number | null
}
export interface Dividen { tanggal: string; jumlah: number }
export interface Gerbang { id: string; nama: string; status: Status; nilai: string; catatan: string }
export interface Hasil { jendela: number; ember: 'A' | 'B' | 'C' | 'BELUM'; gerbang: Gerbang[]; jendelaPenuh: boolean }

// Jendela data. Pedoman V8.5 menulis 5 tahun. Diturunkan ke 4 tahun atas keputusan pengguna (30 Des 2026),
// karena Yahoo Finance umumnya hanya memberi 4-5 tahun. Ini penyimpangan dari pedoman dan harus dicatat di audit.
export const JENDELA = 4
const ok = (x: number | null | undefined): x is number => typeof x === 'number' && Number.isFinite(x)
const urut = (rows: Tahunan[]) => [...rows].sort((a, b) => a.tahun - b.tahun)
const median = (xs: number[]) => {
  if (!xs.length) return NaN
  const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}
const fmt = (x: number, d = 2) => (Number.isFinite(x) ? x.toLocaleString('id-ID', { maximumFractionDigits: d }) : '—')

function dpsPerTahun(div: Dividen[]): Map<number, number> {
  const m = new Map<number, number>()
  for (const d of div) {
    const y = Number(d.tanggal.slice(0, 4))
    if (Number.isFinite(y)) m.set(y, (m.get(y) ?? 0) + d.jumlah)
  }
  return m
}

export function evaluasiGerbang(p: { tahunan: Tahunan[]; dividen: Dividen[]; harga: number | null; sbnPct: number }): Hasil {
  const rows = urut(p.tahunan)
  const w = rows.slice(-JENDELA)
  const jendela = w.length
  const jendelaPenuh = jendela >= JENDELA
  const dps = dpsPerTahun(p.dividen)
  const tamb = (id: string, nama: string, status: Status, nilai: string, catatan: string): Gerbang => ({ id, nama, status, nilai, catatan })
  const gerbang: Gerbang[] = []
  const lastRow = rows[rows.length - 1]

  // Payout per tahun = dividen total / laba bersih (perkiraan: ex-date tahun berjalan)
  const payouts = w.map((r) => {
    const d = dps.get(r.tahun) ?? 0
    return ok(r.laba_bersih) && r.laba_bersih > 0 && ok(r.saham) ? (d * r.saham) / r.laba_bersih : NaN
  })

  // G5 tidak rugi 5 th
  if (!jendelaPenuh) gerbang.push(tamb('G5', `Tidak rugi ${JENDELA} tahun`, 'BELUM BISA DIUJI', `${jendela} th`, `Jendela ${jendela} th, butuh ${JENDELA}`))
  else if (w.some((r) => !ok(r.laba_bersih))) gerbang.push(tamb('G5', `Tidak rugi ${JENDELA} tahun`, 'BELUM BISA DIUJI', '', 'Laba bersih ada yang kosong'))
  else gerbang.push(tamb('G5', `Tidak rugi ${JENDELA} tahun`, w.every((r) => (r.laba_bersih as number) > 0) ? 'LOLOS' : 'GAGAL', '', ''))

  // G1 yield konservatif = laba terendah x payout terendah / saham, dibanding maks(SBN-1,5; 5,5)
  const ambangG1 = Math.max(p.sbnPct - 1.5, 5.5)
  if (!jendelaPenuh || !ok(p.harga) || payouts.some((x) => !Number.isFinite(x))) {
    gerbang.push(tamb('G1', 'Yield konservatif', 'BELUM BISA DIUJI', '', `Butuh jendela ${JENDELA} th, harga, dan laba+saham tiap tahun`))
  } else {
    const labaMin = Math.min(...w.map((r) => r.laba_bersih as number))
    const payMin = Math.min(...payouts)
    const dpsKons = (labaMin * payMin) / (w[w.length - 1]!.saham as number)
    const yld = (dpsKons / (p.harga as number)) * 100
    gerbang.push(tamb('G1', 'Yield konservatif', yld >= ambangG1 ? 'LOLOS' : 'GAGAL', `${fmt(yld)}% vs ${fmt(ambangG1)}%`, 'Ambang maks(SBN-1,5; 5,5%)'))
  }

  // G4 dividen rutin dan tertutup kas
  const bayar = w.filter((r) => (dps.get(r.tahun) ?? 0) > 0).length
  if (!jendelaPenuh || !ok(lastRow?.cfo) || !ok(lastRow?.saham) || !(dps.get(lastRow?.tahun ?? 0) ?? 0)) {
    gerbang.push(tamb('G4', 'Dividen rutin & tertutup kas', 'BELUM BISA DIUJI', `${bayar}/${jendela} th`, 'Butuh CFO, saham, dan dividen terakhir'))
  } else {
    const dLast = (dps.get(lastRow!.tahun) ?? 0) * (lastRow!.saham as number)
    const cover = (lastRow!.cfo as number) / dLast
    const lulus = bayar >= Math.ceil(JENDELA * 0.8) && cover >= 1
    gerbang.push(tamb('G4', 'Dividen rutin & tertutup kas', lulus ? 'LOLOS' : 'GAGAL', `dibayar ${bayar}/${JENDELA} th; CFO/dividen ${fmt(cover)}x`, 'Dividen menurut tahun ex-date (perkiraan)'))
  }

  // G6 leverage: utang bersih / EBITDA <= 2,5x
  const ebitda = lastRow?.ebitda ?? (ok(lastRow?.ebit) && ok(lastRow?.dna) ? (lastRow!.ebit as number) + (lastRow!.dna as number) : null)
  const netDebt = ok(lastRow?.utang) && ok(lastRow?.kas) ? (lastRow!.utang as number) - (lastRow!.kas as number) : null
  if (!ok(ebitda) || !ok(netDebt) || ebitda <= 0) {
    gerbang.push(tamb('G6', 'Leverage', 'BELUM BISA DIUJI', '', 'Butuh utang, kas, dan EBITDA positif'))
  } else {
    const r = netDebt / ebitda
    gerbang.push(tamb('G6', 'Leverage', r <= 2.5 ? 'LOLOS' : 'GAGAL', `${fmt(r)}x`, 'Utang bersih / EBITDA'))
  }

  // G3 valuasi siklus: PER laba rata-rata <= 10x (keputusan 2)
  const labaRata = jendelaPenuh && w.every((r) => ok(r.laba_bersih)) ? w.reduce((a, r) => a + (r.laba_bersih as number), 0) / jendela : null
  const saham = lastRow?.saham
  if (labaRata == null || !ok(saham) || labaRata <= 0 || !ok(p.harga)) {
    gerbang.push(tamb('G3', 'Valuasi siklus (PER <= 10x)', 'BELUM BISA DIUJI', '', `Butuh laba ${JENDELA} th, saham, harga`))
  } else {
    const per = (p.harga as number) / (labaRata / saham)
    gerbang.push(tamb('G3', 'Valuasi siklus (PER <= 10x)', per <= 10 ? 'LOLOS' : 'GAGAL', `PER normal ${fmt(per, 1)}x`, 'Ambang 10x (keputusan 2)'))
  }

  // Q2 pertumbuhan laba CAGR >= 8% dan tidak ada penurunan > 20%
  let cagrVal = NaN
  if (!jendelaPenuh || !w.every((r) => ok(r.laba_bersih) && r.laba_bersih > 0)) {
    gerbang.push(tamb('Q2', 'Pertumbuhan laba CAGR >= 8%', 'BELUM BISA DIUJI', '', `Butuh laba positif ${JENDELA} th`))
  } else {
    const a = w[0]!.laba_bersih as number, b = w[w.length - 1]!.laba_bersih as number
    const cagr = (Math.pow(b / a, 1 / (jendela - 1)) - 1) * 100
    cagrVal = cagr
    const turun = w.slice(1).some((r, i) => (r.laba_bersih as number) / (w[i]!.laba_bersih as number) - 1 < -0.2)
    gerbang.push(tamb('Q2', 'Pertumbuhan laba CAGR >= 8%', cagr >= 8 && !turun ? 'LOLOS' : 'GAGAL', `CAGR ${fmt(cagr)}%`, turun ? 'Ada penurunan laba > 20%' : ''))
  }

  // Q3 kualitas kas: median CFO/laba >= 0,8 dan FCF positif >= 4 dari 5 tahun
  if (!jendelaPenuh || !w.every((r) => ok(r.cfo) && ok(r.laba_bersih) && ok(r.capex))) {
    gerbang.push(tamb('Q3', 'Kualitas kas', 'BELUM BISA DIUJI', '', `Butuh CFO, laba, dan capex ${JENDELA} th`))
  } else {
    const rasio = w.filter((r) => (r.laba_bersih as number) > 0).map((r) => (r.cfo as number) / (r.laba_bersih as number))
    const med = median(rasio)
    const fcfPos = w.filter((r) => (r.cfo as number) - Math.abs(r.capex as number) > 0).length
    gerbang.push(tamb('Q3', 'Kualitas kas', med >= 0.8 && fcfPos >= Math.ceil(JENDELA * 0.8) ? 'LOLOS' : 'GAGAL', `median CFO/laba ${fmt(med)}x; FCF positif ${fcfPos}/${JENDELA}`, ''))
  }

  // Q4 neraca: utang bersih / EBITDA <= 2,0x
  if (!ok(ebitda) || !ok(netDebt) || ebitda <= 0) {
    gerbang.push(tamb('Q4', 'Neraca', 'BELUM BISA DIUJI', '', 'Sama dengan G6'))
  } else {
    const r = netDebt / ebitda
    gerbang.push(tamb('Q4', 'Neraca', r <= 2 ? 'LOLOS' : 'GAGAL', `${fmt(r)}x`, 'Ambang 2,0x'))
  }

  // G7 tata kelola dan Q1 ROIC: tidak ada data di sumber ini
  gerbang.push(tamb('G7', 'Tata kelola', 'BELUM BISA DIUJI', '', 'Perlu opini auditor, pihak berelasi, sanksi: input manual'))
  gerbang.push(tamb('Q1', 'ROIC >= WACC + 5', 'BELUM BISA DIUJI', '', 'Perlu modal investasi dan WACC: input manual'))

  // Ember (Bab 5): A bila payout rata-rata 3 th >= 50%; B bila payout < 50%, ROE >= 15%, CAGR laba >= 8%
  const p3 = payouts.slice(-3).filter(Number.isFinite)
  let ember: Hasil['ember'] = 'BELUM'
  if (p3.length) {
    const payAvg = (p3.reduce((a, b) => a + b, 0) / p3.length) * 100
    const roe = lastRow && ok(lastRow.laba_bersih) && ok(lastRow.ekuitas) && lastRow.ekuitas > 0 ? (lastRow.laba_bersih / lastRow.ekuitas) * 100 : NaN
    const cagrOk = cagrVal >= 8
    if (payAvg >= 50) ember = 'A'
    else if (roe >= 15 && cagrOk) ember = 'B'
  }
  return { jendela, ember, gerbang, jendelaPenuh }
}
