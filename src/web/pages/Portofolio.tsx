import { useState, type FormEvent } from 'react'
import { useDashboard } from '../lib/useDashboard'
import { adminWrite } from '../lib/api'
import { rp, pct, todayIso } from '../lib/format'
import { sum } from '../lib/calc'
import { Card, Stat, Loading, ErrorBox, inputCls, btnPrimary } from '../components/ui'

export default function Portofolio() {
  const { data, loading, error, reload } = useDashboard()
  const [form, setForm] = useState({ stock_code: '', lots: '', avg_price: '', buy_date: todayIso(), portfolio_name: 'PENSIUN' })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  if (loading) return <Loading />
  if (error || !data) return <ErrorBox msg={error} />

  const { holdings, stocks } = data
  const mv = sum(holdings.map((h) => h.marketValue))
  const cost = sum(holdings.map((h) => h.costBasis))
  const est = sum(holdings.map((h) => h.estDivYear))

  // Kode harus ada di daftar emiten yang terpantau
  const picked = stocks.find((s) => s.code === form.stock_code.trim().toUpperCase())
  const codeHint = !form.stock_code
    ? 'Ketik kode, daftar emiten akan muncul'
    : picked
      ? `${picked.name} • harga terakhir ${rp(picked.close)}`
      : 'Kode tidak ada di daftar. Pilih dari saran.'

  async function submit(e: FormEvent) {
    e.preventDefault()
    setMsg(null)
    if (!picked) {
      setMsg('Kode saham tidak dikenal. Pilih dari daftar saran.')
      return
    }
    setBusy(true)
    try {
      await adminWrite('POST', '/api/portfolio', {
        ...form, stock_code: picked.code, lots: Number(form.lots), avg_price: Number(form.avg_price)
      })
      setForm({ ...form, stock_code: '', lots: '', avg_price: '' })
      reload()
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Gagal menyimpan')
    } finally {
      setBusy(false)
    }
  }

  async function remove(id: string, code: string) {
    if (!window.confirm(`Hapus ${code} dari portofolio?`)) return
    try {
      await adminWrite('DELETE', `/api/portfolio?id=${encodeURIComponent(id)}`)
      reload()
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Gagal menghapus')
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Portofolio</h1>
        <p className="text-sm text-slate-400">Kelola lot dan harga beli rata-rata. Mengubah data butuh kunci admin.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat label="Nilai portofolio" value={rp(mv)} sub={`Modal ${rp(cost)}`} />
        <Stat label="Estimasi dividen / tahun" value={rp(est)} tone="gold" />
        <Stat label="Jumlah posisi" value={String(holdings.length)} />
      </div>

      <Card title="Daftar saham" sub="Estimasi dividen dari data 12 bulan terakhir.">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-400">
              <tr className="border-b border-slate-800">
                <th className="py-2">Kode</th><th className="text-right">Lot</th><th className="text-right">Harga beli</th>
                <th className="text-right">Harga kini</th><th className="text-right">Nilai</th><th className="text-right">Gain/Loss</th>
                <th className="text-right">Dividen/thn</th><th className="text-right">YoC</th><th>Bulan bayar</th><th />
              </tr>
            </thead>
            <tbody>
              {holdings.map((h) => (
                <tr key={h.id} className="border-b border-slate-800/60">
                  <td className="py-2"><b className="text-amber-400">{h.code}</b> <span className="text-xs text-slate-500">{h.name}</span></td>
                  <td className="text-right">{h.lots}</td>
                  <td className="text-right">{rp(h.avgPrice)}</td>
                  <td className="text-right">{rp(h.close)}</td>
                  <td className="text-right">{rp(h.marketValue)}</td>
                  <td className={`text-right ${h.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{pct(h.pnlPct)}</td>
                  <td className="text-right">{rp(h.estDivYear)}</td>
                  <td className="text-right">{pct(h.yoc)}</td>
                  <td className="text-xs text-slate-400">{h.divMonths.length ? h.divMonths.join(', ') : '—'}</td>
                  <td className="text-right">
                    <button onClick={() => remove(h.id, h.code)} className="text-xs text-rose-400 hover:underline">Hapus</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {holdings.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Belum ada saham di portofolio.</p>}
        </div>
      </Card>

      <Card title="Tambah transaksi" sub="Pilih kode dari saran, lalu isi lot dan harga beli.">
        <datalist id="kode-saham">
          {stocks.map((s) => (
            <option key={s.code} value={s.code}>{s.name}</option>
          ))}
        </datalist>
        <form onSubmit={submit} className="grid grid-cols-1 gap-3 md:grid-cols-6">
          <div>
            <input
              className={inputCls}
              list="kode-saham"
              autoComplete="off"
              placeholder="Kode (ketik BM...)"
              value={form.stock_code}
              onChange={(e) => setForm({ ...form, stock_code: e.target.value.toUpperCase() })}
              required
            />
            <p className={`mt-1 text-[11px] ${picked ? 'text-emerald-400' : 'text-slate-500'}`}>{codeHint}</p>
          </div>
          <input className={inputCls} type="number" min="1" placeholder="Jumlah lot" value={form.lots}
            onChange={(e) => setForm({ ...form, lots: e.target.value })} required />
          <input className={inputCls} type="number" min="1" placeholder="Harga beli / lembar" value={form.avg_price}
            onChange={(e) => setForm({ ...form, avg_price: e.target.value })} required />
          <input className={inputCls} type="date" value={form.buy_date}
            onChange={(e) => setForm({ ...form, buy_date: e.target.value })} />
          <input className={inputCls} placeholder="Nama portofolio" value={form.portfolio_name}
            onChange={(e) => setForm({ ...form, portfolio_name: e.target.value })} />
          <button className={btnPrimary} disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
        </form>
        {msg && <p className="mt-3 text-sm text-rose-400">{msg}</p>}
      </Card>
    </div>
  )
}
