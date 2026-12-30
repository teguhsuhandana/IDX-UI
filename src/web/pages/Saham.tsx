import { useSearchParams } from 'react-router-dom'
import { useDashboard } from '../lib/useDashboard'
import { useWatchlist } from '../lib/useWatchlist'
import { avg } from '../lib/calc'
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

  // Riset sektoral: rata-rata metrik per sektor
  const groups = new Map<string, { n: number; per: number[]; yld: number[]; roe: number[] }>()
  for (const s of data.stocks) {
    const g = groups.get(s.sector) ?? { n: 0, per: [], yld: [], roe: [] }
    g.n++
    if (s.per > 0) g.per.push(s.per)
    g.yld.push(s.divYield)
    if (s.roe !== 0) g.roe.push(s.roe)
    groups.set(s.sector, g)
  }
  const rows = [...groups.entries()].sort((a, b) => b[1].n - a[1].n)
  return (
    <Card title="Riset sektoral" sub="Rata-rata metrik per sektor dari emiten yang terpantau. Angka rata-rata bisa menyesatkan jika jumlah emiten sedikit.">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-400">
            <tr className="border-b border-slate-800">
              <th className="py-2">Sektor</th><th className="text-right">Emiten</th>
              <th className="text-right">Rata PER</th><th className="text-right">Rata yield</th><th className="text-right">Rata ROE</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, g]) => (
              <tr key={name} className="border-b border-slate-800/60">
                <td className="py-2 font-semibold text-slate-200">{name}</td>
                <td className="text-right">{g.n}</td>
                <td className="text-right">{num(avg(g.per), 1)}</td>
                <td className="text-right">{pct(avg(g.yld))}</td>
                <td className="text-right">{pct(avg(g.roe), 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
