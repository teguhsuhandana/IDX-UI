import { Link } from 'react-router-dom'
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts'
import { useDashboard } from '../lib/useDashboard'
import { sum } from '../lib/calc'
import { rp, rpShort, pct, num, MONTHS } from '../lib/format'
import { Card, Stat, Loading, ErrorBox, btnGhost } from '../components/ui'
import type { Dashboard } from '../lib/api'

export const PALET = ['#f59e0b', '#38bdf8', '#34d399', '#f472b6', '#a78bfa', '#fb7185', '#facc15', '#4ade80', '#60a5fa', '#c084fc', '#f97316', '#2dd4bf']
const TARGET_TAHUN = 30_000_000

function hitung(d: Dashboard) {
  const holdings = d.holdings
  const mv = sum(holdings.map((h) => h.marketValue))
  const cost = sum(holdings.map((h) => h.costBasis))
  const est = sum(holdings.map((h) => h.estDivYear))

  const sektorMap = new Map<string, number>()
  for (const h of holdings) {
    const k = h.sector || 'Lainnya'
    sektorMap.set(k, (sektorMap.get(k) ?? 0) + h.marketValue)
  }
  const sektor = [...sektorMap.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
  const saham = holdings.map((h) => ({ name: h.code, value: h.marketValue })).sort((a, b) => b.value - a.value)
  const kontrib = holdings.map((h) => ({ name: h.code, value: h.estDivYear })).sort((a, b) => b.value - a.value)

  const codes = holdings.map((h) => h.code)
  const proj = MONTHS.map((bulan, i) => {
    const row: Record<string, string | number> = { bulan }
    for (const c of codes) row[c] = 0
    for (const h of holdings) {
      const ms = h.divMonths.filter((m) => m >= 1 && m <= 12)
      if (ms.includes(i + 1)) row[h.code] = h.estDivYear / ms.length
    }
    return row
  })
  const totalBulan = proj.map((r) => codes.reduce((a, c) => a + (Number(r[c]) || 0), 0))
  const peak = Math.max(0, ...totalBulan)
  const peakIdx = totalBulan.indexOf(peak)
  return { holdings, mv, cost, est, sektor, saham, kontrib, codes, proj, peak, peakIdx, gain: mv - cost }
}

export default function Beranda() {
  const { data, loading, error } = useDashboard()
  if (loading) return <Loading />
  if (error || !data) return <ErrorBox msg={error} />
  const v = hitung(data)
  const wealthTotal = sum(data.wealth.map((w) => w.amount))
  const gainPct = v.cost > 0 ? (v.gain / v.cost) * 100 : 0
  const targetPct = Math.min(100, (v.est / TARGET_TAHUN) * 100)

  if (v.holdings.length === 0) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-white">Beranda</h1>
        <Card title="Belum ada portofolio">
          <p className="text-sm text-slate-400">Tambahkan saham di menu Portofolio. Grafik sektor, komposisi, dan proyeksi dividen akan muncul otomatis.</p>
          <Link to="/portofolio" className="mt-4 inline-block text-xs text-amber-400 hover:underline">Buka Portofolio →</Link>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Beranda</h1>
        <p className="text-sm text-slate-400">{v.holdings.length} posisi • {v.sektor.length} sektor • {data.stocks.length} emiten terpantau</p>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat label="Nilai portofolio" value={rp(v.mv)} sub={`${pct(gainPct)} dari modal`} tone={v.gain >= 0 ? 'pos' : 'neg'} />
        <Stat label="Modal (cost basis)" value={rp(v.cost)} sub={`${v.holdings.length} posisi`} />
        <Stat label="Estimasi dividen / tahun" value={rp(v.est)} sub={v.cost > 0 ? `${pct((v.est / v.cost) * 100)} yield on cost` : '—'} tone="gold" />
        <Stat label="Total kekayaan" value={rp(v.mv + wealthTotal)} sub={`Saham ${rp(v.mv)} • lainnya ${rp(wealthTotal)}`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Sebaran sektor" sub="Berdasarkan nilai pasar saat ini" className="lg:col-span-1">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={v.sektor} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2}>
                  {v.sektor.map((_, i) => <Cell key={i} fill={PALET[i % PALET.length]} />)}
                </Pie>
                <Tooltip formatter={(val) => rp(Number(val))} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="mt-3 space-y-1.5 text-xs">
            {v.sektor.map((s, i) => (
              <li key={s.name} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: PALET[i % PALET.length] }} />
                  <span className="text-slate-300">{s.name}</span>
                </span>
                <span className="text-slate-400">{pct((s.value / v.mv) * 100, 1)}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Proyeksi dividen per bulan" sub={`Bulan puncak ${MONTHS[v.peakIdx]} • ${rp(v.peak)}. Warna = emiten.`} className="lg:col-span-2">
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={v.proj} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis dataKey="bulan" stroke="#64748b" fontSize={12} />
                <YAxis stroke="#64748b" fontSize={11} tickFormatter={(x: number) => rpShort(x)} width={72} />
                <Tooltip formatter={(val) => rp(Number(val))} />
                {v.codes.map((c, i) => (
                  <Bar key={c} dataKey={c} stackId="a" fill={PALET[i % PALET.length]} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex flex-wrap gap-3 text-xs">
            {v.codes.map((c, i) => (
              <span key={c} className="flex items-center gap-1.5 text-slate-300">
                <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: PALET[i % PALET.length] }} />{c}
              </span>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-slate-500">Perkiraan dari dividen 12 bulan terakhir, dibagi rata ke bulan pembayaran. Bukan jadwal resmi.</p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Kontribusi dividen per emiten" sub="Estimasi dividen per tahun" className="lg:col-span-2">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={v.kontrib} layout="vertical" margin={{ top: 4, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                <XAxis type="number" stroke="#64748b" fontSize={11} tickFormatter={(x: number) => rpShort(x)} />
                <YAxis type="category" dataKey="name" stroke="#94a3b8" fontSize={12} width={56} />
                <Tooltip formatter={(val) => rp(Number(val))} />
                <Bar dataKey="value" radius={[0, 6, 6, 0]}>
                  {v.kontrib.map((_, i) => <Cell key={i} fill={PALET[v.codes.indexOf(v.kontrib[i]!.name) % PALET.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Target dividen (contoh)" sub="Target contoh Rp 30 juta per tahun">
          <p className="text-3xl font-bold text-amber-400">{pct(targetPct, 0)}</p>
          <div className="mt-3 h-2 rounded bg-slate-800"><div className="h-2 rounded bg-emerald-500" style={{ width: `${targetPct}%` }} /></div>
          <p className="mt-3 text-xs text-slate-400">{rp(v.est)} dari {rp(TARGET_TAHUN)}</p>
          <Link to="/tools/perencanaan" className="mt-4 inline-block text-xs text-amber-400 hover:underline">Hitung rencana →</Link>
        </Card>
      </div>

      <Card title="Posisi saham" action={<Link to="/portofolio" className={btnGhost}>Kelola</Link>}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-400">
              <tr className="border-b border-slate-800"><th className="py-2">Saham</th><th>Sektor</th><th className="text-right">Lot</th><th className="text-right">Nilai</th><th className="text-right">Bobot</th><th className="text-right">Gain/loss</th><th className="text-right">Dividen/thn</th></tr>
            </thead>
            <tbody>
              {v.holdings.map((h, i) => (
                <tr key={h.id} className="border-b border-slate-800/60">
                  <td className="py-2"><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: PALET[i % PALET.length] }} /><Link to={`/saham/${h.code}`} className="font-semibold text-amber-400 hover:underline">{h.code}</Link></td>
                  <td className="text-slate-400">{h.sector}</td>
                  <td className="text-right">{h.lots}</td>
                  <td className="text-right">{rp(h.marketValue)}</td>
                  <td className="text-right">{pct((h.marketValue / v.mv) * 100, 1)}</td>
                  <td className={`text-right ${h.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{pct(h.pnlPct)}</td>
                  <td className="text-right">{rp(h.estDivYear)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[11px] text-slate-500">Yield portofolio: {v.est > 0 && v.mv > 0 ? num((v.est / v.mv) * 100, 2) : '0'}% dari nilai pasar.</p>
      </Card>
    </div>
  )
}
