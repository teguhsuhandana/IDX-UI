import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, Loading, ErrorBox, inputCls } from '../components/ui'
import { rp, pct, num } from '../lib/format'

type Hasil = {
  kode: string; nama: string; sektor: string; harga: number | null; bank: boolean
  ember: string; lolosOtomatis: boolean; gagal: string[]; belum: string[]
  ddm: { valid: boolean; alasan: string; dpsBerkelanjutan: number | null; gPersen: number | null; fv: number | null; mosPersen: number | null }
}

export default function ValuasiDdm() {
  const [rows, setRows] = useState<Hasil[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [q, setQ] = useState('')
  useEffect(() => {
    fetch('/api/screener').then((r) => r.json()).then((j) => {
      if (j.error) throw new Error(j.error)
      setRows(j.hasil)
    }).catch((e: unknown) => setErr(e instanceof Error ? e.message : 'Gagal'))
  }, [])
  if (err) return <ErrorBox msg={err} />
  if (!rows) return <Loading />
  const term = q.trim().toUpperCase()
  const valid = rows
    .filter((r) => r.ddm.valid && (r.ddm.mosPersen ?? -999) > -1e6)
    .filter((r) => !term || r.kode.includes(term) || r.nama.toUpperCase().includes(term))
    .sort((a, b) => (b.ddm.mosPersen ?? 0) - (a.ddm.mosPersen ?? 0))
  return (
    <Card title="Discovery: Valuasi (DDM)"
      sub={`${valid.length} emiten punya nilai wajar DDM valid. Confidence Low (satu metode). Bukan rekomendasi beli.`}
      action={<input className={`${inputCls} max-w-[220px]`} placeholder="Cari kode/nama" value={q} onChange={(e) => setQ(e.target.value)} />}>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-400">
            <tr className="border-b border-slate-800">
              <th className="py-2">Kode</th><th>Sektor</th><th className="text-right">Harga</th>
              <th className="text-right">DPS berkelanjutan</th><th className="text-right">g</th>
              <th className="text-right">Wajar (DDM)</th><th className="text-right">MoS</th><th>Peran</th><th>Gerbang</th>
            </tr>
          </thead>
          <tbody>
            {valid.slice(0, 300).map((r) => (
              <tr key={r.kode} className="border-b border-slate-800/60">
                <td className="py-2"><Link to={`/saham/${r.kode}`} className="font-semibold text-amber-400 hover:underline">{r.kode}</Link>
                  {r.bank && <span className="ml-1 text-[10px] text-sky-400">bank</span>}</td>
                <td className="text-slate-400">{r.sektor}</td>
                <td className="text-right">{r.harga ? rp(r.harga) : '—'}</td>
                <td className="text-right">{r.ddm.dpsBerkelanjutan != null ? rp(r.ddm.dpsBerkelanjutan) : '—'}</td>
                <td className="text-right">{r.ddm.gPersen != null ? pct(r.ddm.gPersen, 1) : '—'}</td>
                <td className="text-right">{r.ddm.fv != null ? rp(r.ddm.fv) : '—'}</td>
                <td className={`text-right font-semibold ${(r.ddm.mosPersen ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{r.ddm.mosPersen != null ? pct(r.ddm.mosPersen, 1) : '—'}</td>
                <td className="text-xs text-slate-300">{r.ember === 'BELUM' ? '—' : r.ember}</td>
                <td className="text-xs">{r.lolosOtomatis ? <span className="text-emerald-400">lolos otomatis</span> : <span className="text-slate-500">{r.gagal.length ? `gagal ${r.gagal.join(', ')}` : `belum ${r.belum.length}`}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {valid.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Belum ada emiten dengan nilai wajar DDM valid. Jalankan Update Fundamental Tahunan dulu.</p>}
      </div>
      <p className="mt-4 text-[11px] text-slate-500">DDM: DPS berkelanjutan = min(rata-rata dividen 3 th, EPS normal x payout). g = min(ROE x retensi, CAGR laba, 5%). Ke {num(12.785, 3)}%. Angka dari data Yahoo, belum diverifikasi.</p>
    </Card>
  )
}
