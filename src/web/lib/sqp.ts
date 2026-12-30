// Mesin hitung SQP-ID V8.5. Setiap fungsi mengikuti Lampiran A pedoman.
// Satuan: persen dinyatakan sebagai angka persen (mis. 8 = 8%) kecuali disebut lain.
// Semua hasil edukatif; bukan nasihat investasi.

export const PREMI_EKUITAS = { bull: 4, base: 5, bear: 6 } as const
export const PAJAK_DIVIDEN_DEFAULT = 10 // asumsi framework, perlu diverifikasi

/** F-KE: biaya modal = yield SBN 10 th + premi (+1 poin bila utang tinggi). */
export function biayaModal(sbnPct: number, premiPct: number, utangTinggi = false): number {
  return sbnPct + premiPct + (utangTinggi ? 1 : 0)
}

/** F-MOS: (FV - Harga) / FV. Hasil dalam persen. Harga di atas FV = negatif. */
export function marginOfSafety(fv: number, harga: number): number {
  if (fv === 0) return NaN
  return ((fv - harga) / fv) * 100
}

/** F-ZONA: zona beli = FV base x 0,8. */
export function zonaBeli(fvBase: number): number {
  return fvBase * 0.8
}

/**
 * F-DDM-ARUS (model 5 tahun dari AKRA, Bab 14):
 * FV = sum_{t=1..N} DPS_t/(1+Ke)^t + EPS_N x PER/(1+Ke)^N
 * DPS_t = EPS_0 x (1+g)^t x payout. Ke dan g dalam persen.
 */
export function nilaiWajarArusKas(p: {
  eps: number; payoutPct: number; perKeluar: number; kePct: number; gPct: number; n?: number
}): number {
  const n = p.n ?? 5
  const ke = p.kePct / 100
  const g = p.gPct / 100
  const pay = p.payoutPct / 100
  let pv = 0
  for (let t = 1; t <= n; t++) {
    pv += (p.eps * Math.pow(1 + g, t) * pay) / Math.pow(1 + ke, t)
  }
  const epsN = p.eps * Math.pow(1 + g, n)
  pv += (epsN * p.perKeluar) / Math.pow(1 + ke, n)
  return pv
}

/**
 * F-IRR: r sehingga harga = sum DPS_t/(1+r)^t + EPS_N x PER/(1+r)^N.
 * Diselesaikan numerik (bisection). Hasil dalam persen. NaN bila tidak ketemu.
 */
export function imbalHasilTahunan(p: {
  harga: number; eps: number; payoutPct: number; perKeluar: number; gPct: number; n?: number
}): number {
  const f = (rPct: number) =>
    nilaiWajarArusKas({ eps: p.eps, payoutPct: p.payoutPct, perKeluar: p.perKeluar, kePct: rPct, gPct: p.gPct, n: p.n }) - p.harga
  let lo = -50, hi = 100 // dalam persen
  let flo = f(lo), fhi = f(hi)
  if (flo * fhi > 0) return NaN
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2
    const fm = f(mid)
    if (flo * fm <= 0) { hi = mid; fhi = fm } else { lo = mid; flo = fm }
  }
  return (lo + hi) / 2
}

/** Gerbang G1: yield konservatif >= maks(SBN - 1,5 poin; 5,5%). */
export function gerbangG1(p: { dpsKonservatif: number; harga: number; sbnPct: number }) {
  const nilai = (p.dpsKonservatif / p.harga) * 100
  const ambang = Math.max(p.sbnPct - 1.5, 5.5)
  const selisih = nilai - ambang
  return {
    nilai, ambang, selisih,
    status: selisih >= 0 ? 'LOLOS' : 'GAGAL',
    nearThreshold: Math.abs(selisih) < 0.25
  } as const
}

/** Gerbang G2: yield dasar + pertumbuhan >= Ke base. */
export function gerbangG2(p: { yieldDasarPct: number; gPct: number; kePct: number }) {
  const nilai = p.yieldDasarPct + p.gPct
  const selisih = nilai - p.kePct
  return {
    nilai, ambang: p.kePct, selisih,
    status: selisih >= 0 ? 'LOLOS' : 'GAGAL',
    nearThreshold: Math.abs(selisih) < 0.25
  } as const
}

/** Batas minimum MOS menurut tingkat keyakinan [V8.3]. */
export function mosMinimum(conf: 'High' | 'Medium' | 'Low'): number {
  return conf === 'High' ? 15 : conf === 'Medium' ? 25 : 35
}

// ---------- Rencana pensiun (Bab 13, Lampiran A) ----------

/** F-MODAL: modal = target dividen bersih/bulan x 12 / (yield kotor x (1 - pajak)). Hasil dalam satuan target. */
export function modalDibutuhkan(targetBersihBulan: number, yieldKotorPct: number, pajakPct = PAJAK_DIVIDEN_DEFAULT): number {
  if (yieldKotorPct <= 0) return NaN
  return (targetBersihBulan * 12) / ((yieldKotorPct / 100) * (1 - pajakPct / 100))
}

/** F-FV-SETOR: nilai akhir modal awal K0 plus setoran C per bulan selama N bulan. return dalam persen per tahun. */
export function nilaiAkhirSetoran(k0: number, cBulanan: number, returnPct: number, nBulan: number): number {
  const i = returnPct / 100 / 12
  const f = Math.pow(1 + i, nBulan)
  if (i === 0) return k0 + cBulanan * nBulan
  return k0 * f + cBulanan * ((f - 1) / i)
}

/** F-SETOR-BTH: setoran bulanan yang dibutuhkan agar mencapai target. Tidak negatif. */
export function setoranDibutuhkan(target: number, k0: number, returnPct: number, nBulan: number): number {
  const i = returnPct / 100 / 12
  const f = Math.pow(1 + i, nBulan)
  if (i === 0) return Math.max(0, (target - k0) / nBulan)
  return Math.max(0, ((target - k0 * f) * i) / (f - 1))
}

/** Dividen bersih per bulan dari modal tertentu. yield kotor dan pajak dalam persen. */
export function dividenBersihBulanan(modal: number, yieldKotorPct: number, pajakPct = PAJAK_DIVIDEN_DEFAULT): number {
  return (modal * (yieldKotorPct / 100) * (1 - pajakPct / 100)) / 12
}

/** F-YOC: yield on cost tahun t = yield awal x (1+g)^t. Persen. */
export function yieldOnCost(yieldAwalPct: number, gDpsPct: number, t: number): number {
  return yieldAwalPct * Math.pow(1 + gDpsPct / 100, t)
}

/** Uji stres dividen: pendapatan bersih setelah penurunan. */
export function stresDividen(dividenBersih: number, penurunanPct: number): number {
  return dividenBersih * (1 - penurunanPct / 100)
}
