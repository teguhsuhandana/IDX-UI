import { Link, useSearchParams } from 'react-router-dom'
import { useDashboard } from '../lib/useDashboard'
import { useWatchlist } from '../lib/useWatchlist'
import { median, WAJAR } from '../lib/calc'
import { pct, num } from '../lib/format'
import { Card, Loading, ErrorBox, ComingSoon, inputCls } from '../components/ui'
import StockTable from '../components/StockTable'

type Kind = 'daftar' | 'sektoral' | 'laporan-tahunan' | 'public-expose'

export default function Saham({ kind }: { kind: Kind }) {
  const { data, loading, error } = useDashboard()
  const { watch, toggle } = useWatchlist()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') || ''

  if (kind === 'laporan-tahunan') {
    return <ComingSoon title="Laporan Tahunan" desc="Menampilkan laporan tahunan per emiten butuh sumber data laporan (misalnya dari situs IDX). Belum tersedia di versi ini." />
  }
  if (kind === 'public-expose') {
    return <ComingSoon title="Public Expose" desc="Jadwal dan materi public expose butuh sumber data pengumuman emiten. Belum tersedia di versi ini." />
  }
  if (loading) return <Loading />
  if (error || !data) return <ErrorBox msg={error} />

  if (kind === 'daftar') {
    const term = q.trim().toLowerCase()
    const rows = data.stocks.filter((s) => `${s.code} ${s.name}`.toLowerCase().includes(term))
    return (
      <Card
        title="Daftar saham"
        sub={`${rows.length} emiten. Bintang untuk menambah ke watchlist.`}
        action={
          <input className={`${inputCls} max-w-[220px]`} placeholder="Cari kode/nama" value={q}
            onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {})} />
        }
      >
        <StockTable rows={rows.slice(0, 300)} watch={watch} onToggle={toggle} />
      </Card>
    )
  }

  // Riset sektoral: median metrik per sektor (nilai di luar batas wajar dibuang dari statistik)
  const groups = new Map<string, { n: number; per: number[]; pbv: number[]; yld: number[]; roe: number[] }>()
  for (const s of data.stocks) {
    const g = groups.get(s.sector) ?? { n: 0, per: [], pbv: [], yld: [], roe: [] }
    g.n++
    if (WAJAR.per(s.per)) g.per.push(s.per)
    if (WAJAR.pbv(s.pbv)) g.pbv.push(s.pbv)
    if (WAJAR.yld(s.divYield)) g.yld.push(s.divYield)
    if (WAJAR.roe(s.roe) && s.roe !== 0) g.roe.push(s.roe)
    groups.set(s.sector, g)
  }
  const rows = [...groups.entries()].sort((a, b) => b[1].n - a[1].n)
  return (
    <Card title="Riset sektoral" sub="Median per sektor. Nilai di luar batas wajar (mis. PER > 100x, ROE > 100%) tidak ikut dihitung. Klik nama sektor untuk daftar emiten.">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-400">
            <tr className="border-b border-slate-800">
              <th className="py-2">Sektor</th><th className="text-right">Emiten</th>
              <th className="text-right">Median PER</th><th className="text-right">Median PBV</th>
              <th className="text-right">Median yield</th><th className="text-right">Median ROE</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, g]) => (
              <tr key={name} className="border-b border-slate-800/60 hover:bg-slate-800/30">
                <td className="py-2 font-semibold">
                  <Link to={`/saham/sektoral/${encodeURIComponent(name)}`} className="text-amber-400 hover:underline">{name}</Link>
                </td>
                <td className="text-right">{g.n}</td>
                <td className="text-right">{Number.isFinite(median(g.per)) ? num(median(g.per), 1) : '—'}</td>
                <td className="text-right">{Number.isFinite(median(g.pbv)) ? num(median(g.pbv), 2) : '—'}</td>
                <td className="text-right">{Number.isFinite(median(g.yld)) ? pct(median(g.yld)) : '—'}</td>
                <td className="text-right">{Number.isFinite(median(g.roe)) ? pct(median(g.roe), 1) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
