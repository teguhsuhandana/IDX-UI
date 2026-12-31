// Harness uji minimal tanpa dependensi tambahan. Gagal = proses keluar dengan kode 1.
export type Hasil = { nama: string; lulus: boolean; detail: string }
const hasil: Hasil[] = []
export function uji(nama: string, kondisi: boolean, detail = '') {
  hasil.push({ nama, lulus: !!kondisi, detail })
}
export function laporkan(judul: string) {
  const gagal = hasil.filter((h) => !h.lulus)
  console.log(`\n${judul}: ${hasil.length - gagal.length}/${hasil.length} lulus`)
  for (const h of hasil) console.log(`  ${h.lulus ? 'ok  ' : 'GAGAL'} ${h.nama}${h.lulus || !h.detail ? '' : '  (' + h.detail + ')'}`)
  if (gagal.length) process.exitCode = 1
}
