import { useState } from 'react'
import * as S from '../lib/sqp'
import { Card, Stat, Field } from '../components/ui'
import { rp, pct } from '../lib/format'
import CekSaham from './CekSaham'
import PenyaringGerbang from './PenyaringGerbang'

type Tab = 'ringkasan' | 'valuasi' | 'rencana' | 'cek' | 'penyaring' | 'uji'
const TABS: { id: Tab; label: string }[] = [
  { id: 'ringkasan', label: 'Ringkasan' },
  { id: 'valuasi', label: 'Valuasi & IRR' },
  { id: 'rencana', label: 'Rencana Pensiun' },
  { id: 'cek', label: 'Cek Gerbang' },
  { id: 'penyaring', label: 'Penyaring Otomatis' },
  { id: 'uji', label: 'Uji Rumus' }
]

const TAHAP = [
  ['0', 'Kelayakan', 'Boleh dianalisis? Notasi BEI, UMA, aksi korporasi'],
  ['1', 'Data & disqualifier', 'Data minimum lengkap? Ada kartu merah?'],
  ['2', 'Ember', 'Dividend Machine (A), Compounder (B), Siklikal (C)'],
  ['3', 'Kualitas bisnis', 'Skor 10 dimensi, bobot V8.3 tidak diubah'],
  ['4', 'Dividen', 'Rutin, tertutup kas, berkelanjutan (R1-R7, BKD)'],
  ['5', 'Proyeksi', '10 langkah, bukti tertulis, batas reinvestasi'],
  ['6', 'Valuasi', 'Ke, nilai wajar, MOS, IRR, confidence'],
  ['7', 'Keputusan', 'Matriks keputusan, bukan skor saja'],
  ['8', 'Eksekusi', 'Batas posisi, beli bertahap, zona beli'],
  ['9', 'Pantau', 'Pemicu jual, peringatan dini, peninjauan kuartalan']
]

export default function Framework() {
  const [tab, setTab] = useState<Tab>('ringkasan')
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Framework SQP-ID V8.5</h1>
        <p className="text-sm text-slate-400">Pedoman memilih saham untuk pensiun dari dividen. Edukatif, belum di-backtest, bukan nasihat investasi.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${tab === t.id ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'ringkasan' && <Ringkasan />}
      {tab === 'valuasi' && <Valuasi />}
      {tab === 'rencana' && <Rencana />}
      {tab === 'cek' && <CekSaham />}
      {tab === 'penyaring' && <PenyaringGerbang />}
      {tab === 'uji' && <Uji />}
    </div>
  )
}

function Ringkasan() {
  return (
    <div className="space-y-6">
      <Card title="Sembilan tahap" sub="Dibaca berurutan. Satu gerbang gagal atau belum bisa diuji = berhenti dan dicatat.">
        <ol className="grid gap-2 md:grid-cols-2">
          {TAHAP.map(([n, judul, isi]) => (
            <li key={n} className="flex gap-3 rounded-xl border border-slate-800 p-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-500 text-xs font-bold text-slate-950">{n}</span>
              <span><b className="text-slate-100">{judul}</b><br /><span className="text-xs text-slate-400">{isi}</span></span>
            </li>
          ))}
        </ol>
      </Card>
      <Card title="Tiga peran dalam portofolio" sub="Setiap saham hanya punya satu peran. Istilah pedoman: ember A, B, C.">
        <div className="grid gap-3 md:grid-cols-3 text-sm">
          <div className="rounded-xl border border-emerald-900 bg-emerald-950/30 p-4"><b className="text-emerald-400">A. Penghasil Dividen</b><span className="ml-1 text-[11px] text-slate-500">(Dividend Machine)</span><p className="mt-1 text-slate-300">Payout rata-rata 3 tahun ≥ 50%. Sumber dividen sekarang. Gerbang G1-G7.</p></div>
          <div className="rounded-xl border border-sky-900 bg-sky-950/30 p-4"><b className="text-sky-400">B. Pertumbuhan Berkualitas</b><span className="ml-1 text-[11px] text-slate-500">(Quality Compounder)</span><p className="mt-1 text-slate-300">Payout &lt; 50%, ROE ≥ 15%, laba tumbuh ≥ 8%/th. Dividen tumbuh dan nilai modal. Gerbang Q1-Q8.</p></div>
          <div className="rounded-xl border border-orange-900 bg-orange-950/30 p-4"><b className="text-orange-400">C. Siklikal dan Peluang</b><span className="ml-1 text-[11px] text-slate-500">(tambahan, bukan dasar pensiun)</span><p className="mt-1 text-slate-300">Tambahan saja, bukan dasar pensiun. Maks 10% portofolio. Gerbang C1-C6.</p></div>
        </div>
      </Card>
      <Card title="Delapan prinsip">
        <ul className="grid gap-2 text-sm text-slate-300 md:grid-cols-2">
          <li>P1 Menjaga modal lebih dulu. Ragu = tunggu.</li>
          <li>P2 Dividen harus dari kas, bukan janji.</li>
          <li>P3 Bayar dengan jarak aman (MOS).</li>
          <li>P4 Proyeksi harus punya bukti tertulis.</li>
          <li>P5 Data tidak cukup = tidak memutuskan.</li>
          <li>P6 Diversifikasi terukur, minimal 8-10 saham.</li>
          <li>P7 Proses mengalahkan prediksi.</li>
          <li>P8 Pensiun adalah arus kas, bukan harga.</li>
        </ul>
      </Card>
    </div>
  )
}

function Valuasi() {
  const [eps, setEps] = useState('134.5')
  const [payout, setPayout] = useState('75')
  const [per, setPer] = useState('9.5')
  const [sbn, setSbn] = useState('7.785')
  const [premi, setPremi] = useState('5')
  const [utang, setUtang] = useState(false)
  const [g, setG] = useState('4')
  const [harga, setHarga] = useState('1260')

  const n = (x: string) => Number(x) || 0
  const ke = S.biayaModal(n(sbn), n(premi), utang)
  const fv = S.nilaiWajarArusKas({ eps: n(eps), payoutPct: n(payout), perKeluar: n(per), kePct: ke, gPct: n(g) })
  const mos = S.marginOfSafety(fv, n(harga))
  const zona = S.zonaBeli(fv)
  const irr = S.imbalHasilTahunan({ harga: n(harga), eps: n(eps), payoutPct: n(payout), perKeluar: n(per), gPct: n(g) })

  return (
    <div className="space-y-6">
      <Card title="Masukan" sub="Ganti angka sesuai analisis Anda. Model 5 tahun, rumus Lampiran A (F-DDM-ARUS, F-IRR).">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Field label="EPS dasar (Rp)" value={eps} onChange={setEps} />
          <Field label="Payout (%)" value={payout} onChange={setPayout} />
          <Field label="PER keluar (x)" value={per} onChange={setPer} />
          <Field label="Pertumbuhan laba (%/th)" value={g} onChange={setG} />
          <Field label="Yield SBN 10 th (%)" value={sbn} onChange={setSbn} />
          <Field label="Premi ekuitas (%)" value={premi} onChange={setPremi} />
          <Field label="Harga pasar (Rp)" value={harga} onChange={setHarga} />
          <label className="flex items-end gap-2 text-xs text-slate-400 pb-2">
            <input type="checkbox" checked={utang} onChange={(e) => setUtang(e.target.checked)} /> Utang tinggi (+1 poin Ke)
          </label>
        </div>
      </Card>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Biaya modal (Ke)" value={pct(ke)} sub="SBN + premi" />
        <Stat label="Nilai wajar (FV)" value={rp(fv)} sub="Model 5 tahun" tone="gold" />
        <Stat label="Margin of safety" value={pct(mos, 1)} sub="(FV − harga) / FV" tone={mos >= 0 ? 'pos' : 'neg'} />
        <Stat label="Zona beli" value={rp(zona)} sub="FV × 0,8" />
      </div>
      <Card title="Imbal hasil tahunan (IRR)" sub="Tingkat r yang membuat harga sekarang = nilai arus kas masa depan.">
        <p className="text-2xl font-bold">{Number.isNaN(irr) ? 'Tidak terhitung' : pct(irr)}</p>
        <p className="mt-2 text-xs text-slate-400">
          Syarat beli peran A: IRR base ≥ Ke ({pct(ke)}). {Number.isNaN(irr) ? '' : irr >= ke ? 'Terpenuhi.' : 'Belum terpenuhi.'}
        </p>
        <p className="mt-2 text-[11px] text-slate-500">Keluaran model dari asumsi, bukan prediksi. Ubah asumsi dan lihat sensitivitasnya.</p>
      </Card>
    </div>
  )
}

function Rencana() {
  const [target, setTarget] = useState('10')
  const [yieldKotor, setYieldKotor] = useState('8')
  const [pajak, setPajak] = useState('10')
  const [ret, setRet] = useState('10')
  const [setoran, setSetoran] = useState('2')
  const [k0, setK0] = useState('0')
  const [tahun, setTahun] = useState('10')

  const n = (x: string) => Number(x) || 0
  const modal = S.modalDibutuhkan(n(target) * 1e6, n(yieldKotor), n(pajak))
  const akhir = S.nilaiAkhirSetoran(n(k0) * 1e6, n(setoran) * 1e6, n(ret), n(tahun) * 12)
  const butuhSetor = S.setoranDibutuhkan(modal, n(k0) * 1e6, n(ret), n(tahun) * 12)
  const divAkhir = S.dividenBersihBulanan(akhir, n(yieldKotor), n(pajak))

  return (
    <div className="space-y-6">
      <Card title="Masukan rencana" sub="Angka dalam rupiah. Pajak dividen 10% adalah asumsi framework.">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Field label="Target dividen bersih/bulan (juta)" value={target} onChange={setTarget} />
          <Field label="Yield kotor (%/th)" value={yieldKotor} onChange={setYieldKotor} />
          <Field label="Pajak dividen (%)" value={pajak} onChange={setPajak} />
          <Field label="Return portofolio (%/th)" value={ret} onChange={setRet} />
          <Field label="Setoran bulanan (juta)" value={setoran} onChange={setSetoran} />
          <Field label="Modal awal (juta)" value={k0} onChange={setK0} />
          <Field label="Jangka waktu (tahun)" value={tahun} onChange={setTahun} />
        </div>
      </Card>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Modal dibutuhkan" value={rp(modal)} sub="Target × 12 / (yield × (1 − pajak))" tone="gold" />
        <Stat label="Modal akhir tahun ke-N" value={rp(akhir)} sub={`Setoran ${rp(n(setoran) * 1e6)}/bln`} />
        <Stat label="Setoran dibutuhkan" value={rp(butuhSetor)} sub="Per bulan untuk mencapai target modal" />
        <Stat label="Dividen bersih/bulan (akhir)" value={rp(divAkhir)} sub="Dari modal akhir, setelah pajak" />
      </div>
      <Card title="Uji stres dividen" sub="Dividen bersih per bulan bila dividen turun.">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-400"><tr className="border-b border-slate-800"><th className="py-2">Skenario</th><th className="text-right">Dividen bersih/bulan</th></tr></thead>
          <tbody>
            {[0, 20, 30, 50].map((p) => (
              <tr key={p} className="border-b border-slate-800/60">
                <td className="py-2">{p === 0 ? 'Sesuai rencana' : `Turun ${p}%`}</td>
                <td className="text-right">{rp(S.stresDividen(divAkhir, p))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  )
}

const TESTS: { nama: string; hitung: () => number; acuan: number; tol: number }[] = [
  { nama: 'Ke base (SBN 7,785% + premi 5)', hitung: () => S.biayaModal(7.785, 5), acuan: 12.79, tol: 0.01 },
  { nama: 'AKRA FV pertumbuhan 0%', hitung: () => S.nilaiWajarArusKas({ eps: 134.5, payoutPct: 75, perKeluar: 9.5, kePct: 12.785, gPct: 0 }), acuan: 1057, tol: 1 },
  { nama: 'AKRA FV pertumbuhan 4%', hitung: () => S.nilaiWajarArusKas({ eps: 134.5, payoutPct: 75, perKeluar: 9.5, kePct: 12.785, gPct: 4 }), acuan: 1250, tol: 1 },
  { nama: 'AKRA FV pertumbuhan 8%', hitung: () => S.nilaiWajarArusKas({ eps: 134.5, payoutPct: 75, perKeluar: 9.5, kePct: 12.785, gPct: 8 }), acuan: 1472, tol: 1 },
  { nama: 'AKRA IRR pertumbuhan 0% @1260', hitung: () => S.imbalHasilTahunan({ harga: 1260, eps: 134.5, payoutPct: 75, perKeluar: 9.5, gPct: 0 }), acuan: 8.2, tol: 0.1 },
  { nama: 'AKRA IRR pertumbuhan 8% @1260', hitung: () => S.imbalHasilTahunan({ harga: 1260, eps: 134.5, payoutPct: 75, perKeluar: 9.5, gPct: 8 }), acuan: 16.9, tol: 0.1 },
  { nama: 'Modal 10 juta/bln, yield 8% (miliar)', hitung: () => S.modalDibutuhkan(10e6, 8) / 1e9, acuan: 1.67, tol: 0.005 },
  { nama: 'Akumulasi 2 juta/bln 10 th @10%', hitung: () => S.nilaiAkhirSetoran(0, 2e6, 10, 120) / 1e6, acuan: 410, tol: 1 },
  { nama: 'Setoran untuk 1 miliar, modal awal 200 juta', hitung: () => S.setoranDibutuhkan(1e9, 200e6, 10, 120) / 1e6, acuan: 2.24, tol: 0.01 },
  { nama: 'Yield on cost awal 7%, DPS tumbuh 5%, tahun 10', hitung: () => S.yieldOnCost(7, 5, 10), acuan: 11.4, tol: 0.05 }
]

function Uji() {
  const hasil = TESTS.map((t) => {
    const got = t.hitung()
    return { ...t, got, lulus: Math.abs(got - t.acuan) <= t.tol }
  })
  const lulus = hasil.filter((h) => h.lulus).length
  return (
    <Card title={`Uji rumus: ${lulus} dari ${hasil.length} lulus`} sub="Tab ini menguji rumus dengan angka contoh dari pedoman (AKRA). Tidak berubah walau Anda mencari saham lain. Untuk data saham, pakai tab Cek Gerbang.">
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase text-slate-400"><tr className="border-b border-slate-800"><th className="py-2">Uji</th><th className="text-right">Hasil</th><th className="text-right">Acuan</th><th className="text-right">Status</th></tr></thead>
        <tbody>
          {hasil.map((h) => (
            <tr key={h.nama} className="border-b border-slate-800/60">
              <td className="py-2">{h.nama}</td>
              <td className="text-right">{Number.isFinite(h.got) ? h.got.toFixed(2) : '—'}</td>
              <td className="text-right">{h.acuan}</td>
              <td className={`text-right font-semibold ${h.lulus ? 'text-emerald-400' : 'text-rose-400'}`}>{h.lulus ? 'LULUS' : 'GAGAL'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}
