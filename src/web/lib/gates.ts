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
  /** False when source lineage/unit/reporting basis is incomplete; prevents financial pass/fail claims. */
  dataQualityComplete?: boolean
  /** ROE bank yang sudah tervalidasi (dari fund_bank_metrics_quality). Dipakai untuk Q1 bank bila ada. */
  bankRoePct?: number | null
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
    const nilai = ok(mg?.roic) ? mg!.roic! : ok(p.bankRoePct) ? p.bankRoePct! : roeOtomatis
    const sumber = ok(mg?.roic) ? 'input manual' : ok(p.bankRoePct) ? 'laporan primer tervalidasi' : 'otomatis, rata-rata'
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
