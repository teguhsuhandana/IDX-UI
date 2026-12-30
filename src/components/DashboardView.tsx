import React, { useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'

export interface Holding {
  code: string
  name: string
  sector: string
  lots: number
  avgPrice: number
  currentPrice: number
  dps: number
  payMonth: string
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

export default function DashboardView({
  holdings,
  onGoPortfolio
}: {
  holdings: Holding[]
  onGoPortfolio: () => void
}) {
  const [period, setPeriod] = useState<'day' | 'month' | 'year'>('day')
  const [targetYearly, setTargetYearly] = useState<number>(30000000)

  const totalModal = holdings.reduce((s, h) => s + h.lots * 100 * h.avgPrice, 0)
  const totalValue = holdings.reduce((s, h) => s + h.lots * 100 * h.currentPrice, 0)
  const totalDivYear = holdings.reduce((s, h) => s + h.lots * 100 * h.dps, 0)
  const capGain = totalValue - totalModal
  const capGainPct = totalModal > 0 ? (capGain / totalModal) * 100 : 0
  const divYield = totalValue > 0 ? (totalDivYear / totalValue) * 100 : 0

  const passiveAmount =
    period === 'day' ? totalDivYear / 365 : period === 'month' ? totalDivYear / 12 : totalDivYear
  const progressPct = Math.min(100, Math.round((totalDivYear / targetYearly) * 100))

  const monthlyData = MONTHS.map((m) => {
    const val = holdings
      .filter((h) => h.payMonth === m)
      .reduce((s, h) => s + h.lots * 100 * h.dps, 0)
    return { month: m, dividen: Math.round(val) }
  })

  const peak = [...monthlyData].sort((a, b) => b.dividen - a.dividen)[0] || { month: 'Mei', dividen: 0 }
  const topHoldings = [...holdings]
    .sort((a, b) => b.lots * b.currentPrice - a.lots * a.currentPrice)
    .slice(0, 3)

  const rp = (n: number) => 'Rp ' + Math.round(n).toLocaleString('id-ID')

  return (
    <div className="space-y-6">
      {/* 4 Kartu KPI Utama */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#111927] border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400">TOTAL NILAI PORTOFOLIO</div>
          <div className="text-2xl font-bold text-white mt-1">{rp(totalValue)}</div>
          <div className={`text-xs mt-1 ${capGain >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {capGain >= 0 ? '+' : ''}{capGainPct.toFixed(2)}% dari modal
          </div>
        </div>

        <div className="bg-[#111927] border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400">TOTAL MODAL (COST BASIS)</div>
          <div className="text-2xl font-bold text-white mt-1">{rp(totalModal)}</div>
          <div className="text-xs text-slate-400 mt-1">{holdings.length} emiten aktif</div>
        </div>

        <div className="bg-[#111927] border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400">ESTIMASI DIVIDEN TAHUNAN</div>
          <div className="text-2xl font-bold text-amber-400 mt-1">{rp(totalDivYear)}</div>
          <div className="text-xs text-emerald-400 mt-1">{divYield.toFixed(2)}% Dividend Yield</div>
        </div>

        <div className="bg-[#111927] border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400">CAPITAL GAIN / LOSS</div>
          <div className={`text-2xl font-bold mt-1 ${capGain >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {rp(capGain)}
          </div>
          <div className="text-xs text-slate-400 mt-1">Belum direalisasi</div>
        </div>
      </div>

      {/* Baris Tengah: Passive Income & Top Holdings */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-[#111927] border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white">Passive Income</span>
            <div className="flex bg-slate-900 rounded-lg p-0.5 text-xs">
              {(['day', 'month', 'year'] as const).map((p) => (
                <button
                  key={p}
                  onClick={() => setPeriod(p)}
                  className={`px-2.5 py-1 rounded-md ${
                    period === p ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-400'
                  }`}
                >
                  {p === 'day' ? 'Hr' : p === 'month' ? 'Bln' : 'Thn'}
                </button>
              ))}
            </div>
          </div>

          <div className="text-3xl font-bold text-white">{rp(passiveAmount)}</div>

          <div>
            <div className="flex justify-between text-xs text-slate-400 mb-1">
              <span>Target: {rp(targetYearly)}/thn</span>
              <span className="text-emerald-400 font-semibold">{progressPct}%</span>
            </div>
            <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${progressPct}%` }} />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800 flex justify-between text-xs text-slate-400">
            <span>Per Jam: {rp(totalDivYear / 8760)}</span>
            <button onClick={() => setTargetYearly(targetYearly + 10000000)} className="text-amber-400 hover:underline">
              + Naikkan Target
            </button>
          </div>
        </div>

        <div className="lg:col-span-2 bg-[#111927] border border-slate-800 rounded-2xl p-5">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h3 className="font-semibold text-white">Proyeksi Dividen Bulanan</h3>
              <p className="text-xs text-slate-400">
                Bulan Puncak: <span className="text-amber-400 font-semibold">{peak.month} ({rp(peak.dividen)})</span>
              </p>
            </div>
            <button
              onClick={onGoPortfolio}
              className="text-xs bg-amber-500/10 text-amber-400 border border-amber-500/30 px-3 py-1.5 rounded-lg hover:bg-amber-500/20"
            >
              Kelola Portofolio →
            </button>
          </div>

          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyData}>
                <XAxis dataKey="month" stroke="#64748b" fontSize={12} />
                <YAxis stroke="#64748b" fontSize={11} tickFormatter={(v) => `${(v / 1e6).toFixed(1)}jt`} />
                <Tooltip
                  formatter={(v: number) => rp(v)}
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#fff' }}
                />
                <Bar dataKey="dividen" fill="#f59e0b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Saham Terbesar */}
      <div className="bg-[#111927] border border-slate-800 rounded-2xl p-5">
        <h3 className="font-semibold text-white mb-3">Saham Terbesar (Top Holdings)</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {topHoldings.map((h) => {
            const val = h.lots * 100 * h.currentPrice
            const pct = ((h.currentPrice - h.avgPrice) / h.avgPrice) * 100
            return (
              <div key={h.code} className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5 flex justify-between items-center">
                <div>
                  <div className="font-bold text-amber-400">{h.code}</div>
                  <div className="text-xs text-slate-400">{h.lots} Lot • {h.sector}</div>
                </div>
                <div className="text-right">
                  <div className="font-semibold text-white text-sm">{rp(val)}</div>
                  <div className={`text-xs ${pct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {pct >= 0 ? '+' : ''}{pct.toFixed(2)}%
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
