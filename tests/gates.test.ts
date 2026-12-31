import { evaluasiGerbang, valuasiDdm, type Tahunan, type Dividen } from '../src/web/lib/gates'
import { uji, laporkan } from './harness'
const laba = [100e9, 110e9, 121e9, 133.1e9]
const mk = (eq: number): Tahunan[] => laba.map((l, i) => ({ tahun: 2022 + i, pendapatan: l * 5, laba_bersih: l, ebit: l * 1.4, dna: l * 0.2, ebitda: l * 1.6, cfo: l * 1.2, capex: l * 0.2, ekuitas: l * eq, utang: 80e9, kas: 30e9, saham: 1e9 }))
const div: Dividen[] = laba.map((l, i) => ({ tanggal: `${2022 + i}-06-15`, jumlah: (0.6 * l) / 1e9 }))
const st = (h: ReturnType<typeof evaluasiGerbang>, id: string) => h.gerbang.find((g) => g.id === id)?.status
const sehat = evaluasiGerbang({ tahunan: mk(8), dividen: div, harga: 1000, sbnPct: 7.785 })
uji('ember A untuk payout 60%', sehat.ember === 'A')
uji('G5/G4/G6/Q2/Q3/Q4 LOLOS untuk data sehat', ['G5', 'G4', 'G6', 'Q2', 'Q3', 'Q4'].every((id) => st(sehat, id) === 'LOLOS'))
uji('G7 dan Q1 BELUM tanpa input', st(sehat, 'G7') === 'BELUM BISA DIUJI' && st(sehat, 'Q1') === 'BELUM BISA DIUJI')
const tiga = evaluasiGerbang({ tahunan: mk(8).slice(-3), dividen: div, harga: 1000, sbnPct: 7.785 })
uji('3 tahun: jendela tidak penuh, G5 BELUM', !tiga.jendelaPenuh && st(tiga, 'G5') === 'BELUM BISA DIUJI')
uji('laba negatif: G5 GAGAL', st(evaluasiGerbang({ tahunan: mk(8).map((r, i) => (i === 1 ? { ...r, laba_bersih: -1e9 } : r)), dividen: div, harga: 1000, sbnPct: 7.785 }), 'G5') === 'GAGAL')
uji('harga 5000: G1 GAGAL', st(evaluasiGerbang({ tahunan: mk(8), dividen: div, harga: 5000, sbnPct: 7.785 }), 'G1') === 'GAGAL')
const bank = evaluasiGerbang({ tahunan: mk(8), dividen: div, harga: 1000, sbnPct: 7.785, bank: true })
uji('bank: G4 memakai payout (LOLOS)', st(bank, 'G4') === 'LOLOS')
uji('bank: G6, Q3, Q4 BELUM', st(bank, 'G6') === 'BELUM BISA DIUJI' && st(bank, 'Q3') === 'BELUM BISA DIUJI' && st(bank, 'Q4') === 'BELUM BISA DIUJI')
const q = (h: ReturnType<typeof evaluasiGerbang>) => h.gerbang.find((g) => g.id === 'Q1')!
const nb = evaluasiGerbang({ tahunan: mk(8), dividen: div, harga: 1000, sbnPct: 7.785 })
uji('ROIC otomatis terhitung walau WACC kosong', q(nb).status === 'BELUM BISA DIUJI' && q(nb).nilai.includes('otomatis'))
uji('ROIC ~12,8% vs WACC 6 -> LOLOS', q(evaluasiGerbang({ tahunan: mk(8), dividen: div, harga: 1000, sbnPct: 7.785, manual: { wacc: 6 } })).status === 'LOLOS')
uji('ROIC ~12,8% vs WACC 10 -> GAGAL', q(evaluasiGerbang({ tahunan: mk(8), dividen: div, harga: 1000, sbnPct: 7.785, manual: { wacc: 10 } })).status === 'GAGAL')
uji('override ROIC dipakai', q(evaluasiGerbang({ tahunan: mk(8), dividen: div, harga: 1000, sbnPct: 7.785, manual: { wacc: 6, roic: 20 } })).nilai.includes('input manual'))
uji('bank ROE 12,5% -> GAGAL', q(evaluasiGerbang({ tahunan: mk(8), dividen: div, harga: 1000, sbnPct: 7.785, bank: true })).status === 'GAGAL')
uji('bank ROE 25% -> LOLOS', q(evaluasiGerbang({ tahunan: mk(4), dividen: div, harga: 1000, sbnPct: 7.785, bank: true })).status === 'LOLOS')
uji('G7 BERSYARAT -> LOLOS', st(evaluasiGerbang({ tahunan: mk(8), dividen: div, harga: 1000, sbnPct: 7.785, manual: { g7: 'BERSYARAT' } }), 'G7') === 'LOLOS')
const ddm = valuasiDdm({ tahunan: mk(8), dividen: div, harga: 1000 })
uji('DDM valid untuk data sehat', ddm.valid)
uji('DDM tanpa dividen tidak valid', !valuasiDdm({ tahunan: mk(8), dividen: [], harga: 1000 }).valid)
uji('DDM Ke <= g tidak valid', !valuasiDdm({ tahunan: mk(8), dividen: div, harga: 1000, kePersen: 0.5 }).valid)
// ROE bank tervalidasi harus dipakai Q1 bank (bug sebelumnya: nilai dibuang diam-diam)
{
  const bankHasil = evaluasiGerbang({ tahunan: mk(8), dividen: div, harga: 1000, sbnPct: 7.785, bank: true, bankRoePct: 24.6 })
  const q1b = bankHasil.gerbang.find((g) => g.id === 'Q1')!
  uji('bank: ROE tervalidasi 24,6% dipakai Q1 (LOLOS)', q1b.status === 'LOLOS' && q1b.nilai.includes('laporan primer'), `(${q1b.nilai})`)
  const bankGagal = evaluasiGerbang({ tahunan: mk(8), dividen: div, harga: 1000, sbnPct: 7.785, bank: true, bankRoePct: 12 })
  uji('bank: ROE tervalidasi 12% -> GAGAL', bankGagal.gerbang.find((g) => g.id === 'Q1')!.status === 'GAGAL')
}
laporkan('Mesin gerbang')
