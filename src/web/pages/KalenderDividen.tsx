import { useDashboard } from '../lib/useDashboard'
import { rp, MONTHS } from '../lib/format'
import { Card, Loading, ErrorBox } from '../components/ui'

export default function KalenderDividen() {
  const { data, loading, error } = useDashboard()
  if (loading) return <Loading />
  if (error || !data) return <ErrorBox msg={error} />

  const thisMonth = new Date().getMonth()
  const byMonth: { code: string; amount: number }[][] = Array.from({ length: 12 }, () => [])
  for (const h of data.holdings) {
    const months = h.divMonths.filter((m) => m >= 1 && m <= 12)
    if (months.length === 0) continue
    const per = h.estDivYear / months.length
    for (const m of months) byMonth[m - 1]!.push({ code: h.code, amount: per })
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Kalender Dividen</h1>
        <p className="text-sm text-slate-400">
          Bulan pembayaran dividen dari saham Anda. Tanggal cum date dan ex date belum tersedia di versi ini.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {MONTHS.map((name, i) => {
          const items = byMonth[i]!
          const total = items.reduce((a, b) => a + b.amount, 0)
          return (
            <Card
              key={name}
              title={`${name} ${i === thisMonth ? '• bulan ini' : ''}`}
              sub={items.length ? `Estimasi ${rp(total)}` : 'Tidak ada pembayaran'}
              className={i === thisMonth ? 'border-amber-500/60' : ''}
            >
              <ul className="space-y-1 text-sm">
                {items.map((it, j) => (
                  <li key={`${it.code}-${j}`} className="flex justify-between">
                    <b className="text-amber-400">{it.code}</b>
                    <span>{rp(it.amount)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
