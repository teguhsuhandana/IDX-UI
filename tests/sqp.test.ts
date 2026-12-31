import * as S from '../src/web/lib/sqp'
import { uji, laporkan } from './harness'
// Angka acuan = angka di pedoman V8.5 sendiri
const near = (a: number, b: number, t: number) => Math.abs(a - b) <= t
const akra = (g: number) => S.nilaiWajarArusKas({ eps: 134.5, payoutPct: 75, perKeluar: 9.5, kePct: 12.785, gPct: g })
uji('Ke base 7,785 + 5 = 12,79', near(S.biayaModal(7.785, 5), 12.785, 0.01))
uji('AKRA FV g0 = 1057', near(akra(0), 1057, 1))
uji('AKRA FV g4 = 1250', near(akra(4), 1250, 1))
uji('AKRA FV g8 = 1472', near(akra(8), 1472, 1))
uji('AKRA IRR g0 @1260 = 8,2', near(S.imbalHasilTahunan({ harga: 1260, eps: 134.5, payoutPct: 75, perKeluar: 9.5, gPct: 0 }), 8.2, 0.1))
uji('Modal 10 juta/bln yield 8% = 1,67 miliar', near(S.modalDibutuhkan(10e6, 8) / 1e9, 1.67, 0.005))
uji('Akumulasi 2 juta/bln 10 th @10% = 410 juta', near(S.nilaiAkhirSetoran(0, 2e6, 10, 120) / 1e6, 410, 1))
uji('Setoran untuk 1 miliar, modal awal 200 juta = 2,24', near(S.setoranDibutuhkan(1e9, 200e6, 10, 120) / 1e6, 2.24, 0.01))
uji('Yield on cost 7% g5 t10 = 11,4', near(S.yieldOnCost(7, 5, 10), 11.4, 0.05))
uji('MOS formula', near(S.marginOfSafety(1250, 1260), -0.8, 0.1))
uji('DDM D1 = DPS x (1+g)', near(S.nilaiWajarDdm({ dpsBerkelanjutan: 100, kePct: 12, gPct: 4 }), 1300, 0.001))
uji('DDM Ke<=g tidak valid', Number.isNaN(S.nilaiWajarDdm({ dpsBerkelanjutan: 100, kePct: 4, gPct: 5 })))
uji('Utang tinggi 2,6x = true', S.utangTinggi(2.6) === true && S.utangTinggi(2.5) === false)
uji('G3 PER 9x LOLOS, 11x GAGAL', S.gerbangG3({ perNormal: 9, mosPct: null }) === 'LOLOS' && S.gerbangG3({ perNormal: 11, mosPct: null }) === 'GAGAL')
laporkan('SQP-ID (rumus)')
