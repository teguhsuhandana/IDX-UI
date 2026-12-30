import { useParams, Link } from 'react-router-dom'
import { useDashboard } from '../lib/useDashboard'
import { useWatchlist } from '../lib/useWatchlist'
import { median, WAJAR } from '../lib/calc'
import { pct, num } from '../lib/format'
import { Card, Stat, Loading, ErrorBox } from '../components/ui'
import StockTable from '../components/StockTable'

export default function SektorDetail() {
  const { sektor = '' } = useParams()
  const nama = decodeURIComponent(sektor)
  const { data, loading, error } = useDashboard()
  const { watch, toggle } = useWatchlist()
  if (loading) return <Loading />
  if (error || !data) return <ErrorBox msg={error} />

  const rows = data.stocks.filter((s) => s.sector === nama).sort((a, b) => a.code.localeCompare(b.code))
  if (rows.length === 0) {
    return (
      <Card title="Sektor tidak ditemukan">
        <Link to="/saham/sektoral" className="text-xs text-amber-400 hover:underline">← Kembali ke riset sektoral</Link>
      </Card>
    )
  }
  const med = (f: (s: typeof rows[number]) => number, ok: (x: number) => boolean, d = 1) => {
    const xs = rows.map(f).filter(ok)
    return xs.length ? num(median(xs), d) : '—'
  }

  return (
    <div className="space-y-6">
      <div>
        <Link to="/saham/sektoral" className="text-xs text-amber-400 hover:underline">← Riset sektoral</Link>
        <h1 className="mt-2 text-2xl font-bold text-white">{nama}</h1>
        <p className="text-sm text-slate-400">{rows.length} emiten terpantau dalam sektor ini</p>
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Median PER" value={med((s) => s.per, WAJAR.per)} sub="Hanya nilai wajar" />
        <Stat label="Median PBV" value={med((s) => s.pbv, WAJAR.pbv, 2)} />
        <Stat label="Median yield" value={(() => { const xs = rows.map((s) => s.divYield).filter(WAJAR.yld); return xs.length ? pct(median(xs)) : '—' })()} tone="gold" />
        <Stat label="Median ROE" value={(() => { const xs = rows.map((s) => s.roe).filter(WAJAR.roe); return xs.length ? pct(median(xs), 1) : '—' })()} />
      </div>
      <Card title="Daftar emiten" sub="Klik kode untuk melihat detail. Bintang untuk watchlist.">
        <StockTable rows={rows} watch={watch} onToggle={toggle} />
      </Card>
      <p className="text-[11px] text-slate-500">Median hanya dihitung dari nilai yang lolos batas wajar. Data sumber sekunder (Yahoo Finance).</p>
    </div>
  )
}
