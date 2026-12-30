import React, { useState } from 'react'
import { Holding } from './DashboardView'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

export function ExtraPages({ mode, holdings }: { mode: 'calendar' | 'wealth' | 'drip'; holdings: Holding[] }) {
  const [cash, setCash] = useState(25000000)
  const [years, setYears] = useState(5)
  const stockVal = holdings.reduce((s, h) => s + h.lots * 100 * h.currentPrice, 0)
  const divYear = holdings.reduce((s, h) => s + h.lots * 100 * h.dps, 0)

  if (mode === 'calendar') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {MONTHS.map((m) => {
          const list = holdings.filter((h) => h.payMonth === m)
          const sum = list.reduce((s, h) => s + h.lots * 100 * h.dps, 0)
          return (
            <div key={m} className="bg-[#111927] border border-slate-800 rounded-2xl p-4">
              <div className="flex justify-between items-center mb-2">
                <span className="font-bold text-white">{m} 2026</span>
                <span className="text-xs text-amber-400 font-semibold">Rp {sum.toLocaleString('id-ID')}</span>
              </div>
              {list.length === 0 ? (
                <p className="text-xs text-slate-500">Tidak ada jadwal dividen</p>
              ) : (
                list.map((h) => (
                  <div key={h.code} className="text-xs text-emerald-400 py-1 border-t border-slate-800/60 flex justify-between">
                    <span>{h.code} ({h.lots} lot)</span>
                    <span>Rp {(h.lots * 100 * h.dps).toLocaleString('id-ID')}</span>
                  </div>
                ))
              )}
            </div>
          )
        })}
      </div>
    )
  }

  if (mode === 'wealth') {
    return (
      <div className="bg-[#111927] border border-slate-800 rounded-2xl p-6 max-w-xl space-y-4">
        <h3 className="font-bold text-white text-lg">My Wealth (Kekayaan Bersih)</h3>
        <div className="flex justify-between text-sm text-slate-300">
          <span>Nilai Aset Saham</span>
          <span className="font-bold text-white">Rp {stockVal.toLocaleString('id-ID')}</span>
        </div>
        <div className="flex justify-between items-center text-sm text-slate-300">
          <span>Saldo Kas / RDN</span>
          <input type="number" value={cash} onChange={(e) => setCash(Number(e.target.value))} className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1 text-right text-white w-40" />
        </div>
        <div className="pt-3 border-t border-slate-800 flex justify-between text-base font-bold text-amber-400">
          <span>Total Kekayaan Bersih</span>
          <span>Rp {(stockVal + cash).toLocaleString('id-ID')}</span>
        </div>
      </div>
    )
  }

  const yieldRate = stockVal > 0 ? divYear / stockVal : 0.08
  const futureVal = Math.round(stockVal * Math.pow(1 + yieldRate, years))
  return (
    <div className="bg-[#111927] border border-slate-800 rounded-2xl p-6 max-w-xl space-y-4">
      <h3 className="font-bold text-white text-lg">Simulasi DRIP (Reinvestasi Dividen)</h3>
      <div className="flex justify-between items-center text-sm text-slate-300">
        <span>Durasi Compounding (Tahun)</span>
        <input type="number" value={years} onChange={(e) => setYears(Number(e.target.value) || 1)} className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1 text-right text-white w-24" />
      </div>
      <div className="pt-3 border-t border-slate-800">
        <div className="text-xs text-slate-400">Estimasi Portofolio dalam {years} Tahun (Yield {(yieldRate * 100).toFixed(1)}%/thn):</div>
        <div className="text-2xl font-bold text-emerald-400 mt-1">Rp {futureVal.toLocaleString('id-ID')}</div>
      </div>
    </div>
  )
}
