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
