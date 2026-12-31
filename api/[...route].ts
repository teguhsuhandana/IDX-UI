import { createClient } from '@libsql/client'
import { assessAnnualDataQuality, assessBankMetricsQuality } from '../src/web/lib/dataQuality'
import { runSqpV83Analysis } from '../src/web/lib/sqpV83Service'
// Mesin gerbang SQP-ID (salinan dari src/web/lib/gates.ts; dijaga sinkron). Disalin ke sini agar API berdiri sendiri.
// Evaluator gerbang SQP-ID V8.5 dari data tahunan. Pure function: mudah diuji.
// Data yang tidak tersedia = BELUM BISA DIUJI (P5). Tidak pernah diisi dari perkiraan.
// Penyimpangan yang disetujui pengguna: jendela 4 tahun (lihat audit bagian E).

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
/** Input manual: G7 dari opini auditor dan sanksi (LOLOS/BERSYARAT/GAGAL); Q1 dari ROIC dan WACC rata-rata 5 th. */
export interface Manual { g7?: 'LOLOS' | 'BERSYARAT' | 'GAGAL' | null; g7Catatan?: string | null; roic?: number | null; wacc?: number | null }

// Jendela data. Pedoman V8.5 menulis 5 tahun; diturunkan ke 4 tahun atas keputusan pengguna (30 Des 2026).
export const JENDELA = 4
// Ke dasar: yield SBN 10 th (7,785%) + premi ekuitas 5%. Dikalibrasi ulang tiap kuartal.
export const KE_DASAR_PERSEN = 12.785

const ok = (x: number | null | undefined): x is number => typeof x === 'number' && Number.isFinite(x)
const urut = (rows: Tahunan[]) => [...rows].sort((a, b) => a.tahun - b.tahun)
const median = (xs: number[]) => {
  if (!xs.length) return NaN
  const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}
const fmt = (x: number, d = 2) => (Number.isFinite(x) ? x.toLocaleString('id-ID', { maximumFractionDigits: d }) : '—')

/** Deteksi bank dari nama industri (Yahoo: "Banks - Regional", "Banks - Diversified", dst). */
export function isBank(industri: string | null | undefined): boolean {
  return /bank/i.test(industri ?? '')
}

function dpsPerTahun(div: Dividen[]): Map<number, number> {
  const m = new Map<number, number>()
  for (const d of div) {
    const y = Number(d.tanggal.slice(0, 4))
    if (Number.isFinite(y)) m.set(y, (m.get(y) ?? 0) + d.jumlah)
  }
  return m
}

export function evaluasiGerbang(p: {
  tahunan: Tahunan[]; dividen: Dividen[]; harga: number | null; sbnPct: number; bank?: boolean; manual?: Manual | null
  dataQualityComplete?: boolean; bankRoePct?: number | null
}): Hasil {
  const bank = !!p.bank
  const rows = urut(p.tahunan)
  const w = rows.slice(-JENDELA)
  const jendela = w.length
  const jendelaPenuh = jendela >= JENDELA
  const dps = dpsPerTahun(p.dividen)
  const lastRow = rows[rows.length - 1]
  const g = (id: string, nama: string, status: Status, nilai: string, catatan: string): Gerbang => ({ id, nama, status, nilai, catatan })
  const gerbang: Gerbang[] = []
  const minDividen = Math.ceil(JENDELA * 0.8)
  const BANK_NOTE = 'Aturan bank (CAR, NPL, LDR) belum tersedia di sumber ini'

  // Payout per tahun = dividen total / laba bersih (perkiraan: tahun ex-date)
  const payouts = w.map((r) => {
    const d = dps.get(r.tahun) ?? 0
    return ok(r.laba_bersih) && r.laba_bersih > 0 && ok(r.saham) ? (d * r.saham) / r.laba_bersih : NaN
  })

  // G5 tidak rugi
  if (!jendelaPenuh) gerbang.push(g('G5', `Tidak rugi ${JENDELA} tahun`, 'BELUM BISA DIUJI', `${jendela} th`, `Jendela ${jendela} th, butuh ${JENDELA}`))
  else if (w.some((r) => !ok(r.laba_bersih))) gerbang.push(g('G5', `Tidak rugi ${JENDELA} tahun`, 'BELUM BISA DIUJI', '', 'Laba bersih ada yang kosong'))
  else gerbang.push(g('G5', `Tidak rugi ${JENDELA} tahun`, w.every((r) => (r.laba_bersih as number) > 0) ? 'LOLOS' : 'GAGAL', '', ''))

  // G1 yield konservatif = laba terendah x payout terendah / saham, dibanding maks(SBN-1,5; 5,5)
  const ambangG1 = Math.max(p.sbnPct - 1.5, 5.5)
  if (!jendelaPenuh || !ok(p.harga) || payouts.some((x) => !Number.isFinite(x))) {
    gerbang.push(g('G1', 'Yield konservatif', 'BELUM BISA DIUJI', '', `Butuh jendela ${JENDELA} th, harga, dan laba+saham tiap tahun`))
  } else {
    const labaMin = Math.min(...w.map((r) => r.laba_bersih as number))
    const payMin = Math.min(...payouts)
    const dpsKons = (labaMin * payMin) / (w[w.length - 1]!.saham as number)
    const yld = (dpsKons / (p.harga as number)) * 100
    gerbang.push(g('G1', 'Yield konservatif', yld >= ambangG1 ? 'LOLOS' : 'GAGAL', `${fmt(yld)}% vs ${fmt(ambangG1)}%`, 'Ambang maks(SBN-1,5; 5,5%)'))
  }

  // G4 dividen rutin dan tertutup kas. Bank: dinilai dari payout (CFO tidak relevan untuk bank).
  const bayar = w.filter((r) => (dps.get(r.tahun) ?? 0) > 0).length
  if (bank) {
    const payLast = payouts[payouts.length - 1]
    if (!jendelaPenuh || payLast == null || !Number.isFinite(payLast)) {
      gerbang.push(g('G4', 'Dividen rutin (aturan bank)', 'BELUM BISA DIUJI', `${bayar}/${jendela} th`, 'Butuh laba dan dividen tiap tahun'))
    } else {
      const lulus = bayar >= minDividen && payLast <= 0.8
      gerbang.push(g('G4', 'Dividen rutin (aturan bank)', lulus ? 'LOLOS' : 'GAGAL', `dibayar ${bayar}/${JENDELA} th; payout ${fmt(payLast * 100, 0)}%`, 'Bank: payout <= 80% (perkiraan)'))
    }
  } else if (!jendelaPenuh || !ok(lastRow?.cfo) || !ok(lastRow?.saham) || !(dps.get(lastRow?.tahun ?? 0) ?? 0)) {
    gerbang.push(g('G4', 'Dividen rutin & tertutup kas', 'BELUM BISA DIUJI', `${bayar}/${jendela} th`, 'Butuh CFO, saham, dan dividen terakhir'))
  } else {
    const dLast = (dps.get(lastRow!.tahun) ?? 0) * (lastRow!.saham as number)
    const cover = (lastRow!.cfo as number) / dLast
    const lulus = bayar >= minDividen && cover >= 1
    gerbang.push(g('G4', 'Dividen rutin & tertutup kas', lulus ? 'LOLOS' : 'GAGAL', `dibayar ${bayar}/${JENDELA} th; CFO/dividen ${fmt(cover)}x`, 'Dividen menurut tahun ex-date (perkiraan)'))
  }

  // G6 leverage dan Q4 neraca: utang bersih / EBITDA. Bank: aturan terpisah.
  const ebitda = lastRow?.ebitda ?? (ok(lastRow?.ebit) && ok(lastRow?.dna) ? (lastRow!.ebit as number) + (lastRow!.dna as number) : null)
  const netDebt = ok(lastRow?.utang) && ok(lastRow?.kas) ? (lastRow!.utang as number) - (lastRow!.kas as number) : null
  const rasioUtang = ok(ebitda) && ok(netDebt) && ebitda > 0 ? netDebt / ebitda : null
  if (bank) {
    gerbang.push(g('G6', 'Leverage (aturan bank)', 'BELUM BISA DIUJI', '', BANK_NOTE))
  } else if (rasioUtang == null) {
    gerbang.push(g('G6', 'Leverage', 'BELUM BISA DIUJI', '', 'Butuh utang, kas, dan EBITDA positif'))
  } else {
    gerbang.push(g('G6', 'Leverage', rasioUtang <= 2.5 ? 'LOLOS' : 'GAGAL', `${fmt(rasioUtang)}x`, 'Utang bersih / EBITDA'))
  }

  // G3 valuasi siklus: PER laba rata-rata <= 10x
  const labaRata = jendelaPenuh && w.every((r) => ok(r.laba_bersih)) ? w.reduce((a, r) => a + (r.laba_bersih as number), 0) / jendela : null
  const saham = lastRow?.saham
  if (labaRata == null || !ok(saham) || labaRata <= 0 || !ok(p.harga)) {
    gerbang.push(g('G3', 'Valuasi siklus (PER <= 10x)', 'BELUM BISA DIUJI', '', `Butuh laba ${JENDELA} th, saham, harga`))
  } else {
    const per = (p.harga as number) / (labaRata / saham)
    gerbang.push(g('G3', 'Valuasi siklus (PER <= 10x)', per <= 10 ? 'LOLOS' : 'GAGAL', `PER normal ${fmt(per, 1)}x`, 'Ambang 10x'))
  }

  // Q2 pertumbuhan laba CAGR >= 8% dan tidak ada penurunan > 20%
  let cagrVal = NaN
  if (!jendelaPenuh || !w.every((r) => ok(r.laba_bersih) && r.laba_bersih > 0)) {
    gerbang.push(g('Q2', 'Pertumbuhan laba CAGR >= 8%', 'BELUM BISA DIUJI', '', `Butuh laba positif ${JENDELA} th`))
  } else {
    const a = w[0]!.laba_bersih as number, b = w[w.length - 1]!.laba_bersih as number
    const cagr = (Math.pow(b / a, 1 / (jendela - 1)) - 1) * 100
    cagrVal = cagr
    const turun = w.slice(1).some((r, i) => (r.laba_bersih as number) / (w[i]!.laba_bersih as number) - 1 < -0.2)
    gerbang.push(g('Q2', 'Pertumbuhan laba CAGR >= 8%', cagr >= 8 && !turun ? 'LOLOS' : 'GAGAL', `CAGR ${fmt(cagr)}%`, turun ? 'Ada penurunan laba > 20%' : ''))
  }

  // Q3 kualitas kas. Bank: tidak dinilai dengan CFO.
  if (bank) {
    gerbang.push(g('Q3', 'Kualitas kas (aturan bank)', 'BELUM BISA DIUJI', '', BANK_NOTE))
  } else if (!jendelaPenuh || !w.every((r) => ok(r.cfo) && ok(r.laba_bersih) && ok(r.capex))) {
    gerbang.push(g('Q3', 'Kualitas kas', 'BELUM BISA DIUJI', '', `Butuh CFO, laba, dan capex ${JENDELA} th`))
  } else {
    const rasio = w.filter((r) => (r.laba_bersih as number) > 0).map((r) => (r.cfo as number) / (r.laba_bersih as number))
    const med = median(rasio)
    const fcfPos = w.filter((r) => (r.cfo as number) - Math.abs(r.capex as number) > 0).length
    gerbang.push(g('Q3', 'Kualitas kas', med >= 0.8 && fcfPos >= minDividen ? 'LOLOS' : 'GAGAL', `median CFO/laba ${fmt(med)}x; FCF positif ${fcfPos}/${JENDELA}`, ''))
  }

  // Q4 neraca: utang bersih / EBITDA <= 2,0x. Bank: aturan terpisah.
  if (bank) {
    gerbang.push(g('Q4', 'Neraca (aturan bank)', 'BELUM BISA DIUJI', '', BANK_NOTE))
  } else if (rasioUtang == null) {
    gerbang.push(g('Q4', 'Neraca', 'BELUM BISA DIUJI', '', 'Sama dengan G6'))
  } else {
    gerbang.push(g('Q4', 'Neraca', rasioUtang <= 2 ? 'LOLOS' : 'GAGAL', `${fmt(rasioUtang)}x`, 'Ambang 2,0x'))
  }

  // G7 tata kelola dan Q1 ROIC: input manual
  const mg = p.manual ?? null
  if (mg?.g7) {
    // BERSYARAT dianggap lulus gerbang umum (pedoman: G7 LOLOS atau BERSYARAT), dengan catatan
    const st: Status = mg.g7 === 'GAGAL' ? 'GAGAL' : 'LOLOS'
    gerbang.push(g('G7', 'Tata kelola', st, mg.g7, mg.g7Catatan || 'Input manual'))
  } else {
    gerbang.push(g('G7', 'Tata kelola', 'BELUM BISA DIUJI', '', 'Belum diisi: input manual'))
  }
  // Q1 (tahap 1): ROIC otomatis dari laporan. NOPAT = EBIT x (1 - 22%, perkiraan); modal investasi = ekuitas + utang - kas.
  // Bank (Financial Services/Banks): Q1 = ROE >= 15% (pedoman V8.5). WACC tetap input manual (tahap 2 belum ada).
  const TARIF_PAJAK_PERKIRAAN = 0.22
  const roicTahun = w.map((r) => {
    if (!ok(r.ebit) || !ok(r.ekuitas) || !ok(r.utang) || !ok(r.kas)) return NaN
    const ic = r.ekuitas + r.utang - r.kas
    return ic > 0 ? ((r.ebit * (1 - TARIF_PAJAK_PERKIRAAN)) / ic) * 100 : NaN
  })
  const roicOtomatis = roicTahun.every(Number.isFinite) && roicTahun.length >= 1
    ? roicTahun.reduce((a, b) => a + b, 0) / roicTahun.length : null
  const roeTahun = w.map((r) => (ok(r.laba_bersih) && ok(r.ekuitas) && r.ekuitas > 0 ? (r.laba_bersih / r.ekuitas) * 100 : NaN))
  const roeOtomatis = roeTahun.every(Number.isFinite) && roeTahun.length >= 1
    ? roeTahun.reduce((a, b) => a + b, 0) / roeTahun.length : null
  if (bank) {
    const nilai = ok(p.bankRoePct) ? p.bankRoePct! : ok(mg?.roic) ? mg!.roic! : roeOtomatis
    const sumber = ok(p.bankRoePct) ? 'laporan bank tervalidasi' : ok(mg?.roic) ? 'input manual' : 'otomatis, rata-rata'
    if (!ok(nilai)) gerbang.push(g('Q1', 'ROE >= 15% (aturan bank)', 'BELUM BISA DIUJI', '', 'Butuh laba dan ekuitas tiap tahun'))
    else gerbang.push(g('Q1', 'ROE >= 15% (aturan bank)', nilai >= 15 ? 'LOLOS' : 'GAGAL', `ROE ${fmt(nilai)}% (${sumber})`, 'Pedoman V8.5 untuk bank'))
  } else {
    const roic = ok(mg?.roic) ? mg!.roic! : roicOtomatis
    const sumber = ok(mg?.roic) ? 'input manual' : 'otomatis, pajak 22% perkiraan'
    if (!ok(roic)) {
      gerbang.push(g('Q1', 'ROIC >= WACC + 5', 'BELUM BISA DIUJI', '', 'Butuh EBIT, ekuitas, utang, dan kas tiap tahun'))
    } else if (!ok(mg?.wacc)) {
      gerbang.push(g('Q1', 'ROIC >= WACC + 5', 'BELUM BISA DIUJI', `ROIC ${fmt(roic)}% (${sumber})`, 'WACC belum diisi'))
    } else {
      const lulus = roic >= (mg!.wacc as number) + 5
      gerbang.push(g('Q1', 'ROIC >= WACC + 5', lulus ? 'LOLOS' : 'GAGAL', `ROIC ${fmt(roic)}% (${sumber}) vs WACC ${fmt(mg!.wacc as number)}% + 5`, 'Rata-rata jendela'))
    }
  }

  // Peran (ember) dari pedoman Bab 5: A bila payout 3 th >= 50%; B bila payout < 50%, ROE >= 15%, CAGR >= 8%
  const p3 = payouts.slice(-3).filter(Number.isFinite)
  let ember: Hasil['ember'] = 'BELUM'
  if (p3.length) {
    const payAvg = (p3.reduce((a, b) => a + b, 0) / p3.length) * 100
    const roe = lastRow && ok(lastRow.laba_bersih) && ok(lastRow.ekuitas) && lastRow.ekuitas > 0 ? (lastRow.laba_bersih / lastRow.ekuitas) * 100 : NaN
    if (payAvg >= 50) ember = 'A'
    else if (roe >= 15 && cagrVal >= 8) ember = 'B'
  }
  if (p.dataQualityComplete === false) {
    for (const item of gerbang) {
      item.status = 'BELUM BISA DIUJI'
      item.catatan = item.catatan
        ? `Kualitas/provenance data belum lengkap. ${item.catatan}`
        : 'Kualitas/provenance data belum lengkap; hasil finansial belum boleh dinyatakan LOLOS/GAGAL.'
    }
    ember = 'BELUM'
  }
  return { jendela, ember, gerbang, jendelaPenuh }
}

/**
 * Nilai wajar DDM (F-DDM dan DPS berkelanjutan R6, pedoman Bab 7 dan Lampiran A).
 * DPS berkelanjutan = min(rata-rata DPS 3 th, EPS normal x payout kebijakan).
 * g = min(ROE x (1 - payout), CAGR laba, 5%), tidak negatif (uji kewajaran Q5).
 * FV = D1 / (Ke - g), D1 = DPS berkelanjutan x (1 + g). Hanya valid bila Ke > g.
 */
export function valuasiDdm(p: {
  tahunan: Tahunan[]; dividen: Dividen[]; harga: number | null; kePersen?: number
}): { valid: boolean; alasan: string; dpsBerkelanjutan: number | null; gPersen: number | null; fv: number | null; mosPersen: number | null } {
  const ke = p.kePersen ?? KE_DASAR_PERSEN
  const rows = urut(p.tahunan).slice(-JENDELA)
  const dps = dpsPerTahun(p.dividen)
  const tolak = (alasan: string) => ({ valid: false, alasan, dpsBerkelanjutan: null, gPersen: null, fv: null, mosPersen: null })
  if (rows.length < JENDELA) return tolak(`Jendela ${rows.length} th, butuh ${JENDELA}`)
  if (!ok(p.harga) || p.harga <= 0) return tolak('Harga tidak tersedia')
  const last = rows[rows.length - 1]!
  if (!ok(last.saham) || last.saham <= 0) return tolak('Jumlah saham tidak tersedia')
  if (rows.some((r) => !ok(r.laba_bersih))) return tolak('Laba bersih ada yang kosong')
  if (rows.some((r) => (r.laba_bersih as number) <= 0)) return tolak('Ada tahun rugi: DDM tidak dipakai')

  const epsNormal = rows.reduce((a, r) => a + (r.laba_bersih as number), 0) / rows.length / last.saham
  const payouts = rows.map((r) => ((dps.get(r.tahun) ?? 0) * (r.saham as number)) / (r.laba_bersih as number))
  const payoutKebijakan = payouts.slice(-3).reduce((a, b) => a + b, 0) / Math.min(3, payouts.length)
  const dpsAvg3 = rows.slice(-3).reduce((a, r) => a + (dps.get(r.tahun) ?? 0), 0) / Math.min(3, rows.length)
  if (dpsAvg3 <= 0) return tolak('Tidak ada dividen 3 tahun terakhir')
  const dpsBerkelanjutan = Math.min(dpsAvg3, epsNormal * payoutKebijakan)

  const roe = ((last.laba_bersih as number) / (last.ekuitas ?? NaN)) * 100
  const cagr = (Math.pow((rows[rows.length - 1]!.laba_bersih as number) / (rows[0]!.laba_bersih as number), 1 / (rows.length - 1)) - 1) * 100
  const retensi = 1 - Math.min(1, payoutKebijakan)
  const gPersen = Math.max(0, Math.min(Number.isFinite(roe) ? roe * retensi : 0, cagr, 5))
  if (ke <= gPersen) return tolak(`Ke ${fmt(ke)}% tidak lebih besar dari g ${fmt(gPersen)}%`)

  const d1 = dpsBerkelanjutan * (1 + gPersen / 100)
  const fv = d1 / ((ke - gPersen) / 100)
  const mos = ((fv - p.harga) / fv) * 100
  return { valid: true, alasan: 'DDM tunggal: confidence Low (satu metode)', dpsBerkelanjutan, gPersen, fv, mosPersen: mos }
}


const db = createClient({
  url: process.env.TURSO_DATABASE_URL || '',
  authToken: process.env.TURSO_AUTH_TOKEN
})

// Diatur di Vercel: Settings > Environment Variables > ADMIN_KEY
const ADMIN_KEY = process.env.ADMIN_KEY || ''

// Salinan src/web/lib/kalender.ts dan drip.ts (dijaga sinkron)
// Jadwal dividen dari tanggal ex. Pure: tanpa impor, bisa disalin ke API.
// Cum, recording, dan pembayaran DIPERKIRAKAN dari ex-date (aturan T+2 kira-kira, tanpa hari libur).
// Jadwal resmi emiten harus dicek ke pengumuman BEI.

export type Jenis = 'cum' | 'ex' | 'rec' | 'bayar'
export interface Acara { tanggal: string; kode: string; jenis: Jenis; dps: number; sumber: 'historis' | 'perkiraan'; exDate: string }

export const JENIS_LABEL: Record<Jenis, string> = { cum: 'Cum date', ex: 'Ex date', rec: 'Recording date', bayar: 'Pembayaran' }
export const JENIS_WARNA: Record<Jenis, string> = { cum: '#f59e0b', ex: '#38bdf8', rec: '#a78bfa', bayar: '#34d399' }

function parseIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1, d!))
}
function formatIso(d: Date): string { return d.toISOString().slice(0, 10) }
function geserHari(iso: string, n: number): string {
  const d = parseIso(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return formatIso(d)
}
function akhirPekan(iso: string): boolean {
  const wd = parseIso(iso).getUTCDay()
  return wd === 0 || wd === 6
}
function geserKerja(iso: string, arah: 1 | -1): string {
  let x = iso
  do { x = geserHari(x, arah) } while (akhirPekan(x))
  return x
}

/** Empat acara dari satu tanggal ex: cum (1 hari kerja sebelum), ex, recording (1 hari kerja sesudah), bayar (perkiraan 14 hari sesudah recording). */
export function acaraDariExDate(p: { kode: string; exDate: string; dps: number; sumber: 'historis' | 'perkiraan' }): Acara[] {
  const cum = geserKerja(p.exDate, -1)
  const rec = geserKerja(p.exDate, 1)
  let bayar = geserHari(rec, 14)
  if (akhirPekan(bayar)) bayar = geserKerja(bayar, 1)
  const base = { kode: p.kode, dps: p.dps, sumber: p.sumber, exDate: p.exDate }
  return [
    { ...base, tanggal: cum, jenis: 'cum' },
    { ...base, tanggal: p.exDate, jenis: 'ex' },
    { ...base, tanggal: rec, jenis: 'rec' },
    { ...base, tanggal: bayar, jenis: 'bayar' }
  ]
}

// Simulasi DRIP bulanan. Pure: tanpa impor, bisa disalin ke API.
// Asumsi: pembelian dalam lot 100 lembar di harga penutupan bulan itu. Dividen dibelikan kembali (DRIP)
// pada bulan tanggal ex. Kotor: tanpa pajak dividen dan biaya transaksi. Hasil bukan jaminan.

export interface BulanHarga { bulan: string; close: number }
export interface DivEvent { tanggal: string; jumlah: number }
export interface BarisDrip {
  bulan: string; harga: number; dividenMasuk: number; lembar: number; kas: number; nilai: number
  modalDisetor: number; lembarTanpa: number; nilaiTanpa: number; dividenTunai: number
}

export function simulasiDrip(p: { harga: BulanHarga[]; dividen: DivEvent[]; modal: number; bulanan: number; tahun: number; lotSize?: number }): BarisDrip[] {
  const lot = p.lotSize ?? 100
  const seri = [...p.harga].sort((a, b) => a.bulan.localeCompare(b.bulan)).slice(-(p.tahun * 12))
  const divPerBulan = new Map<string, number>()
  for (const d of p.dividen) {
    const k = d.tanggal.slice(0, 7)
    divPerBulan.set(k, (divPerBulan.get(k) ?? 0) + d.jumlah)
  }
  let lembar = 0, kas = 0               // DRIP
  let lembarTanpa = 0, kasSetor = 0, dividenTunai = 0  // tanpa DRIP: dividen disimpan tunai
  let modalDisetor = 0
  const rows: BarisDrip[] = []
  seri.forEach((b, i) => {
    const perSaham = divPerBulan.get(b.bulan) ?? 0
    // Dividen dihitung dari saham yang dipegang SEBELUM pembelian bulan ini
    const masuk = lembar * perSaham
    const masukTanpa = lembarTanpa * perSaham
    kas += masuk
    dividenTunai += masukTanpa
    const setor = i === 0 ? p.modal : p.bulanan
    modalDisetor += setor
    kas += setor
    kasSetor += setor
    const lots = Math.floor(kas / (b.close * lot))
    lembar += lots * lot
    kas -= lots * lot * b.close
    const lotsTanpa = Math.floor(kasSetor / (b.close * lot))
    lembarTanpa += lotsTanpa * lot
    kasSetor -= lotsTanpa * lot * b.close
    rows.push({
      bulan: b.bulan, harga: b.close, dividenMasuk: masuk, lembar, kas,
      nilai: lembar * b.close + kas, modalDisetor,
      lembarTanpa, nilaiTanpa: lembarTanpa * b.close + kasSetor + dividenTunai, dividenTunai
    })
  })
  return rows
}

/** Ringkasan: nilai akhir, dividen total, return, yield on cost (dividen 12 bln / modal), pendapatan pasif per bulan. */
export function ringkasanDrip(rows: BarisDrip[], seriHarga: BulanHarga[]) {
  if (rows.length === 0) return null
  const akhir = rows[rows.length - 1]!
  const total = rows.reduce((a, r) => a + r.dividenMasuk, 0)
  const dua12 = rows.slice(-12).reduce((a, r) => a + r.dividenMasuk, 0)
  const seri = [...seriHarga].sort((a, b) => a.bulan.localeCompare(b.bulan))
  const tahun = rows.length / 12
  const h0 = seri.length ? seri[Math.max(0, seri.length - rows.length)]!.close : 0
  const h1 = seri.length ? seri[seri.length - 1]!.close : 0
  return {
    nilaiAkhir: akhir.nilai,
    nilaiTanpaDrip: akhir.nilaiTanpa,
    modalDisetor: akhir.modalDisetor,
    dividenTotal: total,
    returnPersen: akhir.modalDisetor > 0 ? ((akhir.nilai - akhir.modalDisetor) / akhir.modalDisetor) * 100 : 0,
    yoc: akhir.modalDisetor > 0 ? (dua12 / akhir.modalDisetor) * 100 : 0,
    pendapatanBulan: dua12 / 12,
    lembar: akhir.lembar,
    cagrHarga: tahun > 0 && h0 > 0 ? (Math.pow(h1 / h0, 1 / tahun) - 1) * 100 : 0
  }
}


// Pastikan tabel yang dipakai menu PanenDividen ada (aman dijalankan berulang).
let tablesReady: Promise<void> | null = null
function ensureTables(): Promise<void> {
  if (!tablesReady) {
    tablesReady = (async () => {
      await db.execute(`CREATE TABLE IF NOT EXISTS portfolios (
        id TEXT PRIMARY KEY, portfolio_name TEXT, stock_code TEXT,
        lots REAL, avg_price REAL, buy_date TEXT)`)
      await db.execute(`CREATE TABLE IF NOT EXISTS gerbang_manual (
        kode TEXT PRIMARY KEY, g7 TEXT, g7_catatan TEXT, roic REAL, wacc REAL, diperbarui TEXT)`)
      await db.execute(`CREATE TABLE IF NOT EXISTS wealth_items (
        id TEXT PRIMARY KEY, category TEXT, name TEXT, amount REAL, notes TEXT)`)
    })().catch((e) => { tablesReady = null; throw e })
  }
  return tablesReady
}

async function loadStocks(): Promise<any[]> {
  const master = await db.execute('SELECT * FROM stock_screener ORDER BY code ASC')
  const latest = await db.execute(`
    SELECT s.stock_code, s.price_close, s.change
    FROM stock_summary s
    JOIN (SELECT stock_code, MAX(date) AS d FROM stock_summary GROUP BY stock_code) m
      ON s.stock_code = m.stock_code AND s.date = m.d
  `)
  const priceMap = new Map<string, any>()
  for (const row of latest.rows) priceMap.set(String(row.stock_code), row)

  return master.rows.map((s: any) => {
    const p: any = priceMap.get(String(s.code)) || {}
    let months: number[] = []
    try { months = JSON.parse(String(s.div_months || '[]')) } catch { months = [] }
    const o = {
      code: String(s.code),
      name: String(s.name || s.code),
      sector: String(s.sector || 'Lainnya'),
      industry: String(s.industry || 'Umum'),
      close: Number(p.price_close || 0),
      change: Number(p.change || 0),
      per: Number(s.per || 0),
      pbv: Number(s.pbv || 0),
      roe: Number(s.roe || 0),
      der: Number(s.der || 0),
      dps: Number(s.dps || 0),
      divYield: Number(s.div_yield || 0),
      divMonths: months,
      fairValue: Number(s.fair_value || 0),
      entryPrice: Number(s.entry_price || 0),
      mosPct: Number(s.mos_pct || 0)
    }
    // Bendera kualitas data: nilai di luar batas wajar tidak ditampilkan (dianggap data rusak)
    const perOk = o.per > 0 && o.per <= 100
    const pbvOk = o.pbv > 0 && o.pbv <= 20
    const roeOk = o.roe > -100 && o.roe <= 100
    const yldOk = o.divYield >= 0 && o.divYield <= 30
    const fvOk = yldOk && o.close > 0 && o.fairValue > 0 && o.fairValue <= o.close * 5 && o.fairValue >= o.close * 0.2
    return {
      ...o,
      perOk, pbvOk, roeOk, yldOk, fvOk,
      fairValue: fvOk ? o.fairValue : 0,
      mosPct: fvOk ? o.mosPct : 0
    }
  })
}

async function loadRows(sql: string): Promise<any[]> {
  try { return (await db.execute(sql)).rows as any[] } catch { return [] }
}

function readBody(req: any): any {
  const b = req.body
  if (b === undefined || b === null || b === '') return {}
  if (typeof b === 'string') { try { return JSON.parse(b) } catch { return {} } }
  return b
}

const newId = (p: string) => `${p}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
const today = () => new Date().toISOString().slice(0, 10)

export default async function handler(req: any, res: any) {
  const url = new URL(req.url || '/', 'http://localhost')
  const path = url.pathname.replace(/\/+$/, '') || '/'
  const method = String(req.method || 'GET').toUpperCase()

  try {
    await ensureTables()
    if (path === '/api/health') return res.status(200).json({ ok: true })

    // ----- BACA (publik) -----
    if (method === 'GET') {
      if (path === '/api/sqp-v83/history') {
        if (!ADMIN_KEY || req.headers?.['x-admin-key'] !== ADMIN_KEY) return res.status(401).json({ error: 'Kunci admin diperlukan untuk membuka histori analisis.' })
        const code = (url.searchParams.get('code') || '').trim().toUpperCase()
        if (!/^[A-Z]{3,5}$/.test(code)) return res.status(400).json({ error: 'Kode emiten tidak valid' })
        try {
          const rows = await db.execute({ sql: 'SELECT id, kode, as_of, status, score, decision, report_json, created_at FROM sqp_v83_analysis_history WHERE kode = ? ORDER BY created_at DESC LIMIT 30', args: [code] })
          return res.status(200).json({ data: rows.rows.map((r: any) => ({ ...r, report: (() => { try { return JSON.parse(String(r.report_json || '{}')) } catch { return null } })() })) })
        } catch (e) {
          console.error('[api/sqp-v83/history] schema belum siap', e)
          return res.status(503).json({ error: 'Tabel histori V8.3 belum tersedia. Migration perlu diterapkan setelah audit schema database.' })
        }
      }
      if (path === '/api/candidates') {
        return res.status(200).json({ data: await loadStocks() })
      }
      if (path === '/api/kalender') {
        const bulanQ = url.searchParams.get('bulan') || ''
        const bulan = /^\d{4}-\d{2}$/.test(bulanQ) ? bulanQ : new Date().toISOString().slice(0, 7)
        const [yy, mm] = bulan.split('-').map(Number)
        const bulanLalu = mm === 1 ? `${yy! - 1}-12` : `${yy}-${String(mm! - 1).padStart(2, '0')}`
        const bulanDepan = mm === 12 ? `${yy! + 1}-01` : `${yy}-${String(mm! + 1).padStart(2, '0')}`
        const hariIni = new Date().toISOString().slice(0, 10)
        const bulanIni = hariIni.slice(0, 7)
        const ambilBulan = async (b: string) => {
          try {
            return (await db.execute({ sql: "SELECT kode, tanggal, jumlah FROM fund_dividen WHERE substr(tanggal,1,7) = ?", args: [b] })).rows as any[]
          } catch { return [] as any[] }
        }
        const [rLalu, rIni, rDepan] = await Promise.all([ambilBulan(bulanLalu), ambilBulan(bulan), ambilBulan(bulanDepan)])
        const acara: any[] = []
        const sudahAda = new Set<string>()
        // Kejadian nyata (historis), dari ex-date tercatat
        for (const r of [...rLalu, ...rIni, ...rDepan]) {
          const tgl = String(r.tanggal)
          if (tgl.slice(0, 7) === bulan) sudahAda.add(`${r.kode}|${tgl.slice(8)}`)
          for (const a of acaraDariExDate({ kode: String(r.kode), exDate: tgl, dps: Number(r.jumlah), sumber: 'historis' })) {
            if (a.tanggal.slice(0, 7) === bulan) acara.push(a)
          }
        }
        // Perkiraan untuk bulan yang belum berlalu: ex-date tahun lalu di bulan yang sama, digeser setahun
        if (bulan > bulanIni) {
          const tahunLalu = `${yy! - 1}-${String(mm).padStart(2, '0')}`
          const rTahunLalu = await ambilBulan(tahunLalu)
          for (const r of rTahunLalu) {
            const hari = String(r.tanggal).slice(8)
            const exBaru = `${bulan}-${hari}`
            if (sudahAda.has(`${r.kode}|${hari}`)) continue
            for (const a of acaraDariExDate({ kode: String(r.kode), exDate: exBaru, dps: Number(r.jumlah), sumber: 'perkiraan' })) {
              if (a.tanggal.slice(0, 7) === bulan) acara.push(a)
            }
          }
        }
        acara.sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.kode.localeCompare(b.kode))
        res.setHeader?.('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400')
        return res.status(200).json({ bulan, acara, catatan: 'Cum, recording, dan pembayaran diperkirakan dari ex-date. Cek jadwal resmi BEI.' })
      }

      if (path === '/api/drip') {
        const code = (url.searchParams.get('code') || '').trim().toUpperCase()
        if (!/^[A-Z]{3,5}$/.test(code)) return res.status(400).json({ error: 'Kode tidak valid' })
        const modal = Math.max(0, Number(url.searchParams.get('modal')) || 0)
        const bulanan = Math.max(0, Number(url.searchParams.get('bulanan')) || 0)
        const tahun = Math.min(30, Math.max(1, Math.round(Number(url.searchParams.get('tahun')) || 5)))
        let harga: any[] = []
        try {
          harga = (await db.execute({ sql: 'SELECT bulan, close FROM harga_bulanan WHERE kode = ? ORDER BY bulan ASC', args: [code] })).rows as any[]
        } catch {
          return res.status(200).json({ error: 'Data harga bulanan belum tersedia. Jalankan workflow "Update Harga Bulanan" di GitHub Actions.' })
        }
        if (harga.length === 0) return res.status(200).json({ error: `Belum ada riwayat harga bulanan untuk ${code}.` })
        let dividen: any[] = []
        try {
          dividen = (await db.execute({ sql: 'SELECT tanggal, jumlah FROM fund_dividen WHERE kode = ? ORDER BY tanggal ASC', args: [code] })).rows as any[]
        } catch { dividen = [] }
        const seri: BulanHarga[] = harga.map((r: any) => ({ bulan: String(r.bulan), close: Number(r.close) }))
        const divEv: DivEvent[] = dividen.map((r: any) => ({ tanggal: String(r.tanggal), jumlah: Number(r.jumlah) }))
        const baris = simulasiDrip({ harga: seri, dividen: divEv, modal, bulanan, tahun })
        const ringkas = ringkasanDrip(baris, seri)
        res.setHeader?.('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400')
        return res.status(200).json({ kode: code, ringkas, baris, catatan: 'Kotor: tanpa pajak dividen dan biaya transaksi. Bukan jaminan hasil.' })
      }

      if (path === '/api/screener') {
        const stocks = await loadStocks()
        const byCode = new Map(stocks.map((x: any) => [x.code, x]))
        const fRows = await loadRows('SELECT * FROM fund_tahunan ORDER BY kode ASC, tahun ASC')
        const dRows = await loadRows('SELECT kode, tanggal, jumlah FROM fund_dividen')
        let qualityRows: any[] = []
        let dividendQualityRows: any[] = []
        let bankQualityRows: any[] = []
        try {
          qualityRows = await loadRows('SELECT * FROM fund_tahunan_quality')
          dividendQualityRows = await loadRows('SELECT * FROM fund_dividen_quality')
          bankQualityRows = await loadRows('SELECT * FROM fund_bank_metrics_quality')
        } catch (e) {
          console.warn('[api/screener] lineage/sector metadata unavailable; financial verdicts will be held', e)
        }
        const qualityByCodeYear = new Map<string, any>()
        for (const q of qualityRows) qualityByCodeYear.set(`${q.kode}:${q.tahun}`, q)
        const dividendQualityByCodeDate = new Map<string, any>()
        for (const q of dividendQualityRows) dividendQualityByCodeDate.set(`${q.kode}:${q.tanggal}`, q)
        const bankQualityByCodeYear = new Map<string, any>()
        for (const q of bankQualityRows) bankQualityByCodeYear.set(`${q.kode}:${q.tahun}`, q)
        const num = (v: any) => (v === null || v === undefined ? null : Number(v))
        const tahunanMap = new Map<string, Tahunan[]>()
        for (const r of fRows) {
          const k = String(r.kode)
          const arr = tahunanMap.get(k) ?? []
          arr.push({
            tahun: Number(r.tahun), pendapatan: num(r.pendapatan), laba_bersih: num(r.laba_bersih),
            ebit: num(r.ebit), dna: num(r.dna), ebitda: num(r.ebitda), cfo: num(r.cfo), capex: num(r.capex),
            ekuitas: num(r.ekuitas), utang: num(r.utang), kas: num(r.kas), saham: num(r.saham)
          })
          tahunanMap.set(k, arr)
        }
        const dividenMap = new Map<string, Dividen[]>()
        for (const r of dRows) {
          const k = String(r.kode)
          const arr = dividenMap.get(k) ?? []
          arr.push({ tanggal: String(r.tanggal), jumlah: Number(r.jumlah) })
          dividenMap.set(k, arr)
        }
        const manualMap = new Map<string, any>()
        try {
          for (const r of (await db.execute('SELECT kode, g7, g7_catatan, roic, wacc FROM gerbang_manual')).rows as any[]) {
            manualMap.set(String(r.kode), { g7: r.g7 ?? null, g7Catatan: r.g7_catatan ?? null, roic: num(r.roic), wacc: num(r.wacc) })
          }
        } catch { /* tabel belum ada: manual kosong */ }
        const SBN_DASAR = 7.785
        const hasil: any[] = []
        for (const [kode, tahunan] of tahunanMap) {
          const st: any = byCode.get(kode)
          if (!st) continue
          const dividen = dividenMap.get(kode) ?? []
          const harga = st.close > 0 ? st.close : null
          const bank = isBank(st.industry)
          const annualWindow = [...tahunan].sort((a, b) => a.tahun - b.tahun).slice(-JENDELA)
          const requiredFields = bank ? ['laba_bersih', 'ekuitas', 'saham'] : ['laba_bersih', 'saham', 'cfo', 'capex', 'ekuitas', 'utang', 'kas', 'ebit', 'dna']
          const parseObject = (value: any) => {
            try { return typeof value === 'string' ? JSON.parse(value || '{}') : (value ?? {}) } catch { return {} }
          }
          const annualQuality = annualWindow.map((row) => {
            const q = qualityByCodeYear.get(`${kode}:${row.tahun}`)
            if (!q) return { status: 'UNUSABLE', issues: ['Metadata lineage tahunan tidak tersedia'] }
            return assessAnnualDataQuality({
              kode, tahun: row.tahun, periode_akhir: q.periode_akhir ?? null,
              sumber: 'yfinance', sumber_ref: q.sumber_ref ?? null,
              diambil: q.diperbarui ?? null, mata_uang: q.mata_uang ?? null,
              skala: num(q.skala), basis_laporan: q.basis_laporan ?? 'TIDAK_DIKETAHUI',
              status_audit: q.status_audit ?? 'UNKNOWN',
              line_item_map: parseObject(q.line_item_map), validasi: parseObject(q.validasi),
              values: row as unknown as Record<string, number | null>
            }, requiredFields)
          })
          const relevantDividendRows = dRows.filter((r: any) => String(r.kode) === kode && annualWindow.some((y) => String(r.tanggal).slice(0, 4) === String(y.tahun)))
          const dividendsComplete = relevantDividendRows.every((r: any) => {
            const q = dividendQualityByCodeDate.get(`${kode}:${r.tanggal}`)
            return !!q && !!q.adjustment_basis && q.adjustment_basis !== 'UNKNOWN'
          })
          const bankAnnualQuality = bank ? annualWindow.map((row) => {
            const q = bankQualityByCodeYear.get(`${kode}:${row.tahun}`)
            if (!q) return { status: 'UNUSABLE', issues: [`Data bank ${row.tahun}: NIM, NPL, CAR, LDR, ROE, Cost of Credit dan laba/ekuitas induk belum tersedia`] }
            const quality = assessBankMetricsQuality({
              kode, tahun: row.tahun, sumber_ref: q.sumber_ref ?? null,
              basis_laporan: q.basis_laporan ?? 'TIDAK_DIKETAHUI', status_audit: q.status_audit ?? 'UNKNOWN',
              metrics: parseObject(q.metrics), line_item_map: parseObject(q.line_item_map), validasi: parseObject(q.validasi)
            })
            return quality
          }) : []
          const bankQualityComplete = !bank || (bankAnnualQuality.length === JENDELA && bankAnnualQuality.every((q) => q.status === 'COMPLETE'))
          const dataQualityComplete = annualWindow.length === JENDELA &&
            annualQuality.every((q) => q.status === 'COMPLETE') && dividendsComplete && bankQualityComplete
          const g = evaluasiGerbang({
            tahunan, dividen, harga, sbnPct: SBN_DASAR, bank,
            manual: manualMap.get(kode) ?? null, dataQualityComplete,
            bankRoePct: bank ? (() => {
              const q = bankQualityByCodeYear.get(`${kode}:${annualWindow[annualWindow.length - 1]?.tahun}`)
              const metrics = parseObject(q?.metrics)
              const validation = parseObject(q?.validasi)
              const value = num(metrics.roe_pct)
              return validation.roe_pct === 'OK' ? value : null
            })() : null
          })
          const d = !dataQualityComplete
            ? { valid: false, alasan: 'Provenance fundamental/dividen belum lengkap; valuasi ditahan.', dpsBerkelanjutan: null, gPersen: null, fv: null, mosPersen: null }
            : bank
              ? { valid: false, alasan: 'DDM tidak digunakan untuk bank. Metode bank yang disyaratkan adalah ROE–Cost of Equity–PBV–growth; modul valuasi bank belum tersedia.', dpsBerkelanjutan: null, gPersen: null, fv: null, mosPersen: null }
              : valuasiDdm({ tahunan, dividen, harga, kePersen: KE_DASAR_PERSEN })
          const gagal = g.gerbang.filter((x) => x.status === 'GAGAL').map((x) => x.id)
          const belum = g.gerbang.filter((x) => x.status === 'BELUM BISA DIUJI').map((x) => x.id)
          const belumOtomatis = belum.filter((id) => id !== 'G7' && id !== 'Q1')
          const lolosOtomatis = g.jendelaPenuh && gagal.length === 0 && belumOtomatis.length === 0 && g.ember !== 'BELUM'
          const lolosLengkap = g.jendelaPenuh && gagal.length === 0 && belum.length === 0 && g.ember !== 'BELUM'
          hasil.push({
            kode, nama: st.name, sektor: st.sector, industri: st.industry, harga, bank,
            jendela: g.jendela, jendelaPenuh: g.jendelaPenuh, ember: g.ember,
            gerbang: g.gerbang, gagal, belum, lolosOtomatis, lolosLengkap, ddm: d,
            dataQualityComplete, dataQualityIssues: [...annualQuality, ...bankAnnualQuality].flatMap((q: any) => q.issues ?? []).slice(0, 12)
          })
        }
        const distribusi: Record<string, { LOLOS: number; GAGAL: number; BELUM: number }> = {}
        for (const h of hasil) {
          for (const x of h.gerbang) {
            const k = (distribusi[x.id] ??= { LOLOS: 0, GAGAL: 0, BELUM: 0 })
            if (x.status === 'LOLOS') k.LOLOS++
            else if (x.status === 'GAGAL') k.GAGAL++
            else k.BELUM++
          }
        }
        res.setHeader?.('Cache-Control', 's-maxage=120, stale-while-revalidate=300')
        return res.status(200).json({
          sumber: 'yfinance (sekunder, UNVERIFIED). Gerbang G7 dan Q1 selalu butuh input manual.',
          ringkasan: {
            diuji: hasil.length,
            jendelaPenuh: hasil.filter((h) => h.jendelaPenuh).length,
            lolosOtomatis: hasil.filter((h) => h.lolosOtomatis).length,
            lolosLengkap: hasil.filter((h) => h.lolosLengkap).length,
            gagalSatu: hasil.filter((h) => h.gagal.length === 1).length,
            dataQualityIncomplete: hasil.filter((h) => !h.dataQualityComplete).length
          },
          distribusi,
          hasil
        })
      }
      if (path === '/api/fundamental') {
        const code = (url.searchParams.get('code') || '').trim().toUpperCase()
        if (!/^[A-Z]{3,5}$/.test(code)) return res.status(400).json({ error: 'Kode tidak valid' })
        let tahunan: any[] = []
        let dividen: any[] = []
        try {
          tahunan = (await db.execute({ sql: 'SELECT * FROM fund_tahunan WHERE kode = ? ORDER BY tahun ASC', args: [code] })).rows as any[]
          dividen = (await db.execute({ sql: 'SELECT tanggal, jumlah FROM fund_dividen WHERE kode = ? ORDER BY tanggal ASC', args: [code] })).rows as any[]
        } catch (e) {
          console.error('[api/fundamental] query gagal', code, e)
          return res.status(503).json({ error: 'Data fundamental sementara tidak dapat dibaca. Silakan coba lagi.' })
        }
        const num = (v: any) => {
          if (v === null || v === undefined) return null
          const n = Number(v)
          return Number.isFinite(n) ? n : null
        }
        let dataQuality: any[] = []
        let dividendQuality: any[] = []
        let bankMetricsQuality: any[] = []
        let qualityAvailable = false
        try {
          const qr = (await db.execute({
            sql: 'SELECT kode, tahun, periode_akhir, mata_uang, skala, basis_laporan, status_audit, sumber_ref, line_item_map, validasi, diperbarui FROM fund_tahunan_quality WHERE kode = ? ORDER BY tahun ASC',
            args: [code]
          })).rows as any[]
          qualityAvailable = true
          dataQuality = qr.map((q: any) => ({
            tahun: Number(q.tahun),
            periodeAkhir: q.periode_akhir ?? null,
            mataUang: q.mata_uang ?? null,
            skala: num(q.skala),
            basisLaporan: q.basis_laporan ?? 'TIDAK_DIKETAHUI',
            statusAudit: q.status_audit ?? 'UNKNOWN',
            sumberRef: q.sumber_ref ?? null,
            lineItemMap: (() => { try { return JSON.parse(String(q.line_item_map || '{}')) } catch { return {} } })(),
            validasi: (() => { try { return JSON.parse(String(q.validasi || '{}')) } catch { return {} } })(),
            diperbarui: q.diperbarui ?? null
          }))
          const dqr = (await db.execute({
            sql: 'SELECT kode, tanggal, adjustment_basis, corporate_action_ref, sumber_ref, validasi, diperbarui FROM fund_dividen_quality WHERE kode = ? ORDER BY tanggal ASC',
            args: [code]
          })).rows as any[]
          dividendQuality = dqr.map((q: any) => ({
            tanggal: q.tanggal, adjustmentBasis: q.adjustment_basis ?? 'UNKNOWN',
            corporateActionRef: q.corporate_action_ref ?? null, sumberRef: q.sumber_ref ?? null,
            validasi: (() => { try { return JSON.parse(String(q.validasi || '{}')) } catch { return {} } })(),
            diperbarui: q.diperbarui ?? null
          }))
          const bqr = (await db.execute({
            sql: 'SELECT kode, tahun, metrics, line_item_map, sumber_ref, basis_laporan, status_audit, validasi, diperbarui FROM fund_bank_metrics_quality WHERE kode = ? ORDER BY tahun ASC',
            args: [code]
          })).rows as any[]
          bankMetricsQuality = bqr.map((q: any) => ({
            tahun: Number(q.tahun),
            metrics: (() => { try { return JSON.parse(String(q.metrics || '{}')) } catch { return {} } })(),
            lineItemMap: (() => { try { return JSON.parse(String(q.line_item_map || '{}')) } catch { return {} } })(),
            sumberRef: q.sumber_ref ?? null, basisLaporan: q.basis_laporan ?? 'TIDAK_DIKETAHUI',
            statusAudit: q.status_audit ?? 'UNKNOWN',
            validasi: (() => { try { return JSON.parse(String(q.validasi || '{}')) } catch { return {} } })(),
            diperbarui: q.diperbarui ?? null
          }))
        } catch (e) {
          console.warn('[api/fundamental] metadata lineage belum tersedia', code, e)
          qualityAvailable = false
        }
        let manual: any = null
        try {
          const mr = (await db.execute({ sql: 'SELECT g7, g7_catatan, roic, wacc, diperbarui FROM gerbang_manual WHERE kode = ?', args: [code] })).rows as any[]
          if (mr[0]) manual = { g7: mr[0].g7 ?? null, g7Catatan: mr[0].g7_catatan ?? null, roic: num(mr[0].roic), wacc: num(mr[0].wacc), diperbarui: mr[0].diperbarui ?? null }
        } catch { manual = null }
        let industri: string | null = null
        try {
          industri = ((await db.execute({ sql: 'SELECT industry FROM stock_screener WHERE code = ?', args: [code] })).rows[0] as any)?.industry ?? null
        } catch { industri = null }
        res.setHeader?.('Cache-Control', 'no-store')
        return res.status(200).json({
          industri,
          manual,
          sumber: 'yfinance (sekunder, UNVERIFIED)',
          dataQualityStatus: qualityAvailable ? 'METADATA_AVAILABLE' : 'LEGACY_UNVERIFIED',
          dataQuality,
          dividendQuality,
          bankMetricsQuality,
          tahunan: tahunan.map((r: any) => ({
            tahun: Number(r.tahun), pendapatan: num(r.pendapatan), laba_bersih: num(r.laba_bersih),
            ebit: num(r.ebit), dna: num(r.dna), ebitda: num(r.ebitda), cfo: num(r.cfo), capex: num(r.capex),
            ekuitas: num(r.ekuitas), utang: num(r.utang), kas: num(r.kas), saham: num(r.saham)
          })),
          dividen: dividen.map((r: any) => ({ tanggal: String(r.tanggal), jumlah: Number(r.jumlah) }))
        })
      }

      if (path === '/api/dashboard') {
        const stocks = await loadStocks()
        const stockByCode = new Map(stocks.map((s) => [s.code, s]))
        const divRowsAll = await loadRows('SELECT kode, tanggal, jumlah FROM fund_dividen ORDER BY tanggal ASC')
        const divByCode = new Map<string, { tanggal: string; jumlah: number }[]>()
        for (const r of divRowsAll) {
          const k = String(r.kode)
          const arr = divByCode.get(k) ?? []
          arr.push({ tanggal: String(r.tanggal), jumlah: Number(r.jumlah) })
          divByCode.set(k, arr)
        }
        const riwayatDividen: { tanggal: string; kode: string; nilai: number }[] = []
        const pfRows = await loadRows('SELECT * FROM portfolios ORDER BY buy_date ASC')
        const wealthRows = await loadRows('SELECT * FROM wealth_items')
        const holdings = pfRows.map((p: any) => {
          const code = String(p.stock_code)
          const st: any = stockByCode.get(code) || { name: code, sector: 'Lainnya', close: 0, dps: 0, divMonths: [] }
          const lots = Number(p.lots)
          const avgPrice = Number(p.avg_price)
          const shares = lots * 100
          const close = st.close || avgPrice
          const costBasis = shares * avgPrice
          const marketValue = shares * close
          const estDivYear = shares * st.dps
          const pnl = marketValue - costBasis
          // Dividen yang diterima: semua kejadian ex-date sejak tanggal beli x jumlah saham
          const beli = String(p.buy_date || '0000-00-00')
          const kejadian = (divByCode.get(code) ?? []).filter((e) => e.tanggal >= beli)
          const dividenDiterima = kejadian.reduce((a, e) => a + e.jumlah * shares, 0)
          for (const e of kejadian) riwayatDividen.push({ tanggal: e.tanggal, kode: code, nilai: e.jumlah * shares })
          return {
            id: String(p.id),
            portfolioName: String(p.portfolio_name || 'PENSIUN'),
            code,
            name: st.name,
            sector: st.sector,
            lots,
            avgPrice,
            close,
            costBasis,
            marketValue,
            estDivYear,
            yoc: costBasis > 0 ? (estDivYear / costBasis) * 100 : 0,
            pnl,
            pnlPct: costBasis > 0 ? (pnl / costBasis) * 100 : 0,
            divMonths: st.divMonths,
            buyDate: String(p.buy_date || ''),
            dividenDiterima
          }
        })
        const wealth = wealthRows.map((w: any) => ({
          id: String(w.id),
          category: String(w.category),
          name: String(w.name),
          amount: Number(w.amount),
          notes: String(w.notes || '')
        }))
        res.setHeader?.('Cache-Control', 's-maxage=60, stale-while-revalidate=300')
        riwayatDividen.sort((a, b) => a.tanggal.localeCompare(b.tanggal))
        return res.status(200).json({ stocks, holdings, wealth, riwayatDividen })
      }
      return res.status(404).json({ error: 'Endpoint tidak ditemukan' })
    }

    // ----- TULIS (wajib kunci admin) -----
    if (!ADMIN_KEY || req.headers?.['x-admin-key'] !== ADMIN_KEY) {
      return res.status(401).json({ error: 'Kunci admin salah atau belum diatur di server' })
    }
    const body = readBody(req)

    if (path === '/api/sqp-v83/analysis' && method === 'POST') {
      let input: any
      let result: any
      try {
        input = body?.analysis ?? body
        result = runSqpV83Analysis(input)
      } catch (e: any) {
        return res.status(400).json({ error: e?.message || 'Input analisis V8.3 tidak valid' })
      }
      const id = newId('sqp83')
      const createdAt = new Date().toISOString()
      try {
        await db.execute({
          sql: 'INSERT INTO sqp_v83_analysis_history (id, kode, as_of, status, score, decision, input_json, report_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          args: [id, result.kode, result.asOf, result.status, result.score.score, result.finalDecision.calon, JSON.stringify(input), JSON.stringify(result), createdAt]
        })
      } catch (e) {
        console.error('[api/sqp-v83/analysis] tabel histori belum siap', e)
        return res.status(503).json({ error: 'Analisis berhasil dihitung tetapi belum tersimpan. Tabel histori V8.3 belum tersedia; migration belum diterapkan.' })
      }
      return res.status(200).json({ ok: true, id, result })
    }

    if (path === '/api/manual' && method === 'POST') {
      const kode = String(body.kode || '').trim().toUpperCase()
      if (!/^[A-Z]{3,5}$/.test(kode)) return res.status(400).json({ error: 'Kode saham tidak valid' })
      const g7 = ['LOLOS', 'BERSYARAT', 'GAGAL'].includes(String(body.g7 || '')) ? String(body.g7) : null
      const g7c = String(body.g7_catatan || '').slice(0, 300) || null
      const roic = body.roic === '' || body.roic == null ? null : Number(body.roic)
      const wacc = body.wacc === '' || body.wacc == null ? null : Number(body.wacc)
      if (roic !== null && !Number.isFinite(roic)) return res.status(400).json({ error: 'ROIC tidak valid' })
      if (wacc !== null && !Number.isFinite(wacc)) return res.status(400).json({ error: 'WACC tidak valid' })
      await db.execute({
        sql: `INSERT INTO gerbang_manual (kode, g7, g7_catatan, roic, wacc, diperbarui) VALUES (?, ?, ?, ?, ?, ?)
              ON CONFLICT(kode) DO UPDATE SET g7=excluded.g7, g7_catatan=excluded.g7_catatan, roic=excluded.roic, wacc=excluded.wacc, diperbarui=excluded.diperbarui`,
        args: [kode, g7, g7c, roic, wacc, new Date().toISOString().slice(0, 10)]
      })
      return res.status(200).json({ ok: true })
    }

    if (path === '/api/portfolio' && method === 'POST') {
      const code = String(body.stock_code || '').trim().toUpperCase()
      const lots = Number(body.lots)
      const avg = Number(body.avg_price)
      const buyDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.buy_date || '')) ? String(body.buy_date) : today()
      if (!/^[A-Z]{3,5}$/.test(code)) return res.status(400).json({ error: 'Kode saham tidak valid' })
      if (!Number.isInteger(lots) || lots <= 0) return res.status(400).json({ error: 'Jumlah lot harus bilangan bulat di atas 0' })
      if (!Number.isFinite(avg) || avg <= 0) return res.status(400).json({ error: 'Harga beli tidak valid' })
      const id = newId('pf')
      await db.execute({
        sql: 'INSERT INTO portfolios (id, portfolio_name, stock_code, lots, avg_price, buy_date) VALUES (?, ?, ?, ?, ?, ?)',
        args: [id, String(body.portfolio_name || 'PENSIUN').slice(0, 40), code, lots, avg, buyDate]
      })
      return res.status(200).json({ ok: true, id })
    }

    if (path === '/api/portfolio' && method === 'DELETE') {
      const id = url.searchParams.get('id') || ''
      if (!id || id.length > 100) return res.status(400).json({ error: 'ID tidak valid' })
      await db.execute({ sql: 'DELETE FROM portfolios WHERE id = ?', args: [id] })
      return res.status(200).json({ ok: true })
    }

    if (path === '/api/wealth' && method === 'POST') {
      const name = String(body.name || '').trim().slice(0, 80)
      const amount = Number(body.amount)
      if (!name) return res.status(400).json({ error: 'Nama aset wajib diisi' })
      if (!Number.isFinite(amount) || amount < 0) return res.status(400).json({ error: 'Nilai aset tidak valid' })
      const id = newId('wl')
      await db.execute({
        sql: 'INSERT INTO wealth_items (id, category, name, amount, notes) VALUES (?, ?, ?, ?, ?)',
        args: [id, String(body.category || 'Lainnya').slice(0, 40), name, amount, String(body.notes || '').slice(0, 200)]
      })
      return res.status(200).json({ ok: true, id })
    }

    if (path === '/api/wealth' && method === 'DELETE') {
      const id = url.searchParams.get('id') || ''
      if (!id || id.length > 100) return res.status(400).json({ error: 'ID tidak valid' })
      await db.execute({ sql: 'DELETE FROM wealth_items WHERE id = ?', args: [id] })
      return res.status(200).json({ ok: true })
    }

    return res.status(404).json({ error: 'Endpoint tidak ditemukan' })
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Terjadi kesalahan di server' })
  }
}
