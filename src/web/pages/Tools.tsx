import { useState } from 'react'
import { Card, inputCls } from '../components/ui'
import { rp } from '../lib/format'

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block text-xs text-slate-400">
      {label}
      <input className={`${inputCls} mt-1`} type="number" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

export default function Tools({ kind }: { kind: 'drip' | 'plan' }) {
  if (kind === 'plan') return <Perencanaan />
  return <Kalkulator />
}

function Kalkulator() {
  const [modal, setModal] = useState('10000000')
  const [setoran, setSetoran] = useState('1000000')
  const [yld, setYld] = useState('8')
  const [growth, setGrowth] = useState('5')
  const [tahun, setTahun] = useState('10')

  const m = Number(modal) || 0
  const s = Number(setoran) || 0
  const y = (Number(yld) || 0) / 100
  const g = (Number(growth) || 0) / 100
  const n = Math.min(40, Math.max(1, Math.round(Number(tahun) || 1)))

  const rows: { year: number; income: number; end: number }[] = []
  let cap = m
  for (let t = 1; t <= n; t++) {
    const start = cap
    const income = start * y
    cap = (start + s * 12) * (1 + y + g)
    rows.push({ year: t, income, end: cap })
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Kalkulator Dividen (DRIP)</h1>
        <p className="text-sm text-slate-400">Simulasi dividen yang diinvestasikan kembali. Ini perkiraan, bukan jaminan hasil.</p>
      </div>
      <Card title="Asumsi">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Field label="Modal awal (Rp)" value={modal} onChange={setModal} />
          <Field label="Setoran per bulan (Rp)" value={setoran} onChange={setSetoran} />
          <Field label="Yield dividen (%/thn)" value={yld} onChange={setYld} />
          <Field label="Kenaikan harga (%/thn)" value={growth} onChange={setGrowth} />
          <Field label="Lama (tahun)" value={tahun} onChange={setTahun} />
        </div>
        <p className="mt-3 text-[11px] text-slate-500">Asumsi: total return per tahun = yield + kenaikan harga, dan dividen dibelikan kembali.</p>
      </Card>
      <Card title="Hasil per tahun">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-400">
              <tr className="border-b border-slate-800"><th className="py-2">Tahun</th><th className="text-right">Dividen tahun ini</th><th className="text-right">Nilai akhir tahun</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.year} className="border-b border-slate-800/60">
                  <td className="py-2">{r.year}</td>
                  <td className="text-right text-amber-400">{rp(r.income)}</td>
                  <td className="text-right">{rp(r.end)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

function Perencanaan() {
  const [target, setTarget] = useState('30000000')
  const [yld, setYld] = useState('8')
  const [saat, setSaat] = useState('0')
  const [setoran, setSetoran] = useState('1000000')

  const t = Number(target) || 0
  const y = (Number(yld) || 0) / 100
  const now = Number(saat) || 0
  const s = Number(setoran) || 0
  const butuh = y > 0 ? t / y : 0
  const kurang = Math.max(0, butuh - now)
  const bulan = s > 0 ? Math.ceil(kurang / s) : 0

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Perencanaan Portofolio</h1>
        <p className="text-sm text-slate-400">Berapa modal yang dibutuhkan agar dividen mencapai target per tahun.</p>
      </div>
      <Card title="Target">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Field label="Target dividen / tahun (Rp)" value={target} onChange={setTarget} />
          <Field label="Yield rata-rata (%/thn)" value={yld} onChange={setYld} />
          <Field label="Modal saat ini (Rp)" value={saat} onChange={setSaat} />
          <Field label="Setoran per bulan (Rp)" value={setoran} onChange={setSetoran} />
        </div>
      </Card>
      <Card title="Hasil">
        <ul className="space-y-2 text-sm">
          <li>Modal dibutuhkan: <b className="text-amber-400">{rp(butuh)}</b></li>
          <li>Kekurangan modal: <b>{rp(kurang)}</b></li>
          <li>Perkiraan waktu (tanpa pertumbuhan harga): <b>{bulan} bulan (sekitar {(bulan / 12).toFixed(1)} tahun)</b></li>
        </ul>
        <p className="mt-3 text-[11px] text-slate-500">Hitungan sederhana. Yield tidak dijamin dan bisa berubah.</p>
      </Card>
    </div>
  )
}
