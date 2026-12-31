import { acaraDariExDate } from '../src/web/lib/kalender'
import { simulasiDrip, ringkasanDrip } from '../src/web/lib/drip'
import { xirr } from '../src/web/lib/portfolio'
import { uji, laporkan } from './harness'
const cum = (ex: string) => acaraDariExDate({ kode: 'X', exDate: ex, dps: 1, sumber: 'historis' }).find((a) => a.jenis === 'cum')?.tanggal
const bayar = acaraDariExDate({ kode: 'BBCA', exDate: '2026-12-30', dps: 35, sumber: 'historis' }).find((a) => a.jenis === 'bayar')?.tanggal
uji('cum = hari kerja sebelum ex (Rabu -> Selasa)', cum('2026-12-30') === '2026-12-29')
uji('cum Senin -> Jumat (lewati akhir pekan)', cum('2026-12-28') === '2026-12-25')
uji('bayar = 14 Jan 2027 (Kamis)', bayar === '2027-01-14')
const h = [{ bulan: '2025-01', close: 100 }, { bulan: '2025-02', close: 100 }, { bulan: '2025-03', close: 100 }]
const r1 = simulasiDrip({ harga: h, dividen: [{ tanggal: '2025-02-15', jumlah: 1 }], modal: 10000, bulanan: 0, tahun: 1 })
uji('DRIP nilai akhir 10.100', Math.abs(r1[2]!.nilai - 10100) < 0.01)
const r2 = simulasiDrip({ harga: [{ bulan: '2025-01', close: 100 }, { bulan: '2025-02', close: 100 }], dividen: [{ tanggal: '2025-01-10', jumlah: 1 }], modal: 0, bulanan: 10000, tahun: 1 })
uji('dividen sebelum punya saham tidak dihitung', r2[0]!.dividenMasuk === 0)
uji('setoran bulan 2 membeli 100 lembar', r2[1]!.lembar === 100)
uji('ringkasan modal disetor 10.000', ringkasanDrip(r1, h)?.modalDisetor === 10000)
uji('XIRR -100 lalu +110 setahun = 10%', Math.abs(xirr([{ tanggal: '2024-01-01', nilai: -100 }, { tanggal: '2025-01-01', nilai: 110 }]) - 10) < 0.05)
laporkan('Kalender, DRIP, portofolio')
