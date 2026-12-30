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
