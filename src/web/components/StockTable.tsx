import { Link } from 'react-router-dom'
import { Star } from 'lucide-react'
import type { Stock } from '../lib/api'
import { rp, pct, num } from '../lib/format'

export default function StockTable({ rows, watch, onToggle }: {
  rows: Stock[]; watch: string[]; onToggle: (code: string) => void
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase text-slate-400">
          <tr className="border-b border-slate-800">
            <th className="py-2 pr-2" />
            <th className="py-2">Kode</th>
            <th>Nama</th>
            <th>Sektor</th>
            <th className="text-right">Harga</th>
            <th className="text-right">Yield</th>
            <th className="text-right">PER</th>
            <th className="text-right">PBV</th>
            <th className="text-right">ROE</th>
            <th className="text-right">DER</th>
            <th className="text-right">Wajar</th>
            <th className="text-right">MoS</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.code} className="border-b border-slate-800/60 hover:bg-slate-800/30">
              <td className="py-2 pr-2">
                <button onClick={() => onToggle(s.code)} aria-label={`Watchlist ${s.code}`}>
                  <Star size={16} className={watch.includes(s.code) ? 'fill-amber-400 text-amber-400' : 'text-slate-600'} />
                </button>
              </td>
              <td className="py-2 font-semibold"><Link to={`/saham/${s.code}`} className="text-amber-400 hover:underline">{s.code}</Link></td>
              <td className="max-w-[220px] truncate text-slate-300"><Link to={`/saham/${s.code}`} className="hover:underline">{s.name}</Link></td>
              <td className="text-slate-400">{s.sector}</td>
              <td className="text-right">{rp(s.close)}</td>
              <td className="text-right">{s.yldOk ? pct(s.divYield) : <span className="text-slate-600" title="Di luar batas wajar">—</span>}</td>
              <td className="text-right">{s.perOk ? num(s.per, 1) : <span className="text-slate-600" title="PER tidak valid (laba negatif atau di luar batas)">—</span>}</td>
              <td className="text-right">{s.pbvOk ? num(s.pbv, 2) : <span className="text-slate-600" title="PBV di luar batas wajar">—</span>}</td>
              <td className="text-right">{s.roeOk ? pct(s.roe, 1) : <span className="text-slate-600" title="ROE di luar batas wajar">—</span>}</td>
              <td className="text-right">{num(s.der / 100, 2)}x</td>
              <td className="text-right">{s.fvOk ? rp(s.fairValue) : <span className="text-slate-600" title="Nilai wajar lama tidak valid">—</span>}</td>
              <td className={`text-right ${s.fvOk ? (s.mosPct > 0 ? 'text-emerald-400' : 'text-rose-400') : 'text-slate-600'}`}>{s.fvOk ? pct(s.mosPct, 1) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Tidak ada data.</p>}
    </div>
  )
}
