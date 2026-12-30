import { Link } from 'react-router-dom'
import { useDashboard } from '../lib/useDashboard'
import { monthlyProjection, sum } from '../lib/calc'
import { rp, rpShort, pct, MONTHS } from '../lib/format'
import { Card, Stat, Loading, ErrorBox, btnGhost } from '../components/ui'

const TARGET_TAHUN = 30_000_000

export default function Beranda() {
  const { data, loading, error } = useDashboard()
  if (loading) return <Loading />
  if (error || !data) return <ErrorBox msg={error} />

  const { holdings, wealth, stocks } = data
  const mv = sum(holdings.map((h) => h.marketValue))
  const cost = sum(holdings.map((h) => h.costBasis))
  const est = sum(holdings.map((h) => h.estDivYear))
  const gain = mv - cost
  const gainPct = cost > 0 ? (gain / cost) * 100 : 0
  const wealthTotal = sum(wealth.map((w) => w.amount))
  const proj = monthlyProjection(holdings)
  const maxM = Math.max(1, ...proj)
  const peakIdx = proj.indexOf(Math.max(...proj))
  const top = [...holdings].sort((a, b) => b.marketValue - a.marketValue).slice(0, 5)
  const targetPct = Math.min(100, (est / TARGET_TAHUN) * 100)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Beranda</h1>
        <p className="text-sm text-slate-400">Ringkasan portofolio dividen Anda • {stocks.length} emiten terpantau</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total nilai portofolio" value={rp(mv)} sub={`${pct(gainPct)} dari modal`} tone={gain >= 0 ? 'pos' : 'neg'} />
        <Stat label="Total modal (cost basis)" value={rp(cost)} sub={`${holdings.length} posisi`} />
        <Stat label="Estimasi dividen / tahun" value={rp(est)} sub={cost > 0 ? `${pct((est / cost) * 100)} yield on cost` : '—'} tone="gold" />
        <Stat label="Capital gain / loss" value={rp(gain)} sub="Belum direalisasi" tone={gain >= 0 ? 'pos' : 'neg'} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card
          title="Proyeksi dividen bulanan"
          sub={`Bulan puncak: ${MONTHS[peakIdx]} (${rp(proj[peakIdx] || 0)})`}
          className="lg:col-span-2"
        >
          <div className="flex h-56 items-end gap-2">
            {proj.map((v, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[10px] text-slate-400">{v > 0 ? rpShort(v) : ''}</span>
                <div className="w-full rounded-t bg-amber-500/80" style={{ height: `${(v / maxM) * 100}%`, minHeight: v > 0 ? 4 : 0 }} />
                <span className="text-[11px] text-slate-500">{MONTHS[i]}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-slate-500">Perkiraan dari dividen 12 bulan terakhir, dibagi rata ke bulan pembayaran. Bukan jadwal resmi.</p>
        </Card>

        <Card title="Target dividen (contoh)" sub="Target contoh Rp 30 juta per tahun.">
          <p className="text-3xl font-bold text-amber-400">{pct(targetPct, 0)}</p>
          <div className="mt-3 h-2 rounded bg-slate-800">
            <div className="h-2 rounded bg-emerald-500" style={{ width: `${targetPct}%` }} />
          </div>
          <p className="mt-3 text-xs text-slate-400">{rp(est)} dari {rp(TARGET_TAHUN)}</p>
          <Link to="/tools/perencanaan" className="mt-4 inline-block text-xs text-amber-400 hover:underline">Hitung rencana →</Link>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Saham terbesar" action={<Link to="/portofolio" className={btnGhost}>Kelola</Link>}>
          {top.length === 0 ? (
            <p className="text-sm text-slate-400">Belum ada portofolio. Tambahkan di menu Portofolio.</p>
          ) : (
            <ul className="divide-y divide-slate-800">
              {top.map((h) => (
                <li key={h.id} className="flex items-center justify-between py-2 text-sm">
                  <span><b className="text-amber-400">{h.code}</b> <span className="text-slate-400">{h.lots} lot</span></span>
                  <span className="text-right">
                    {rp(h.marketValue)}
                    <br />
                    <span className={`text-xs ${h.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{pct(h.pnlPct)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Total kekayaan" sub="Saham + aset lain dari menu My Wealth">
          <p className="text-2xl font-bold">{rp(mv + wealthTotal)}</p>
          <p className="mt-1 text-xs text-slate-400">Saham {rp(mv)} • Lainnya {rp(wealthTotal)}</p>
          <Link to="/my-wealth" className="mt-4 inline-block text-xs text-amber-400 hover:underline">Buka My Wealth →</Link>
        </Card>
      </div>
    </div>
  )
}
