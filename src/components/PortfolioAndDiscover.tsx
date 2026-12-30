import React, { useState } from 'react'
import { Holding } from './DashboardView'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

export function PortfolioPage({ holdings, onAdd, onRemove }: {
  holdings: Holding[]
  onAdd: (h: Holding) => void
  onRemove: (code: string) => void
}) {
  const [code, setCode] = useState('')
  const [lots, setLots] = useState('10')
  const [avg, setAvg] = useState('3000')
  const [dps, setDps] = useState('250')
  const [month, setMonth] = useState('Mei')

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!code.trim()) return
    onAdd({
      code: code.toUpperCase(),
      name: code.toUpperCase() + ' Tbk.',
      sector: 'Financials',
      lots: Number(lots) || 1,
      avgPrice: Number(avg) || 1000,
      currentPrice: Number(avg) || 1000,
      dps: Number(dps) || 0,
      payMonth: month
    })
    setCode('')
  }

  return (
    <div className="space-y-5">
      <form onSubmit={submit} className="bg-[#111927] border border-slate-800 rounded-2xl p-4 grid grid-cols-2 md:grid-cols-6 gap-3">
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Kode (BBRI)" className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white" />
        <input value={lots} onChange={(e) => setLots(e.target.value)} type="number" placeholder="Lot" className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white" />
        <input value={avg} onChange={(e) => setAvg(e.target.value)} type="number" placeholder="Avg Beli" className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white" />
        <input value={dps} onChange={(e) => setDps(e.target.value)} type="number" placeholder="DPS/Thn" className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white" />
        <select value={month} onChange={(e) => setMonth(e.target.value)} className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white">
          {MONTHS.map((m) => <option key={m} value={m}>Cair: {m}</option>)}
        </select>
        <button type="submit" className="bg-amber-500 text-slate-950 font-bold rounded-lg px-4 py-2 text-sm hover:bg-amber-400">+ Tambah</button>
      </form>

      <div className="bg-[#111927] border border-slate-800 rounded-2xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs text-slate-400 border-b border-slate-800">
            <tr>
              <th className="p-3">Emiten</th><th className="p-3">Lot</th><th className="p-3">Avg</th>
              <th className="p-3">Pasar</th><th className="p-3">Dividen/Thn</th><th className="p-3">Cair</th><th className="p-3">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {holdings.map((h) => (
              <tr key={h.code}>
                <td className="p-3 font-bold text-amber-400">{h.code}</td>
                <td className="p-3 text-white">{h.lots}</td>
                <td className="p-3 text-slate-300">Rp {h.avgPrice.toLocaleString('id-ID')}</td>
                <td className="p-3 text-white">Rp {h.currentPrice.toLocaleString('id-ID')}</td>
                <td className="p-3 text-emerald-400">Rp {(h.lots * 100 * h.dps).toLocaleString('id-ID')}</td>
                <td className="p-3 text-slate-300">{h.payMonth}</td>
                <td className="p-3"><button onClick={() => onRemove(h.code)} className="text-xs text-rose-400">Hapus</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function DiscoverPage({ stocks }: { stocks: any[] }) {
  const [sector, setSector] = useState('ALL')
  const sectors = ['ALL', ...Array.from(new Set(stocks.map((s) => s.sector).filter(Boolean)))]
  const list = sector === 'ALL' ? stocks : stocks.filter((s) => s.sector === sector)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {sectors.map((sec) => (
          <button key={sec} onClick={() => setSector(sec)} className={`px-3 py-1 rounded-xl text-xs border ${sector === sec ? 'bg-amber-500 text-slate-950 font-bold border-amber-500' : 'bg-[#111927] text-slate-300 border-slate-800'}`}>
            {sec}
          </button>
        ))}
      </div>
      <div className="bg-[#111927] border border-slate-800 rounded-2xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs text-slate-400 border-b border-slate-800">
            <tr>
              <th className="p-3">Kode</th><th className="p-3">Sektor</th><th className="p-3">Harga</th>
              <th className="p-3">Wajar</th><th className="p-3">Entry</th><th className="p-3">MoS %</th><th className="p-3">Sinyal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {list.map((s) => {
              const price = Number(s.close) || 1000
              const fair = Math.round(price * Math.max(0.8, ((Number(s.roe) || 10) / 12) / Math.max(0.5, Number(s.pbv) || 1.2)))
              const mos = fair > 0 ? ((fair - price) / fair) * 100 : 0
              return (
                <tr key={s.code}>
                  <td className="p-3 font-bold text-amber-400">{s.code}</td>
                  <td className="p-3 text-slate-400 text-xs">{s.sector}</td>
                  <td className="p-3 text-white">Rp {price.toLocaleString('id-ID')}</td>
                  <td className="p-3 text-slate-200">Rp {fair.toLocaleString('id-ID')}</td>
                  <td className="p-3 text-sky-400">Rp {Math.round(fair * 0.75).toLocaleString('id-ID')}</td>
                  <td className={`p-3 font-bold ${mos >= 25 ? 'text-emerald-400' : 'text-slate-400'}`}>{mos.toFixed(1)}%</td>
                  <td className="p-3">{mos >= 25 ? <span className="px-2 py-0.5 rounded-full text-xs bg-emerald-500/20 text-emerald-400">SINYAL BELI</span> : <span className="text-xs text-slate-500">Pantau</span>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
