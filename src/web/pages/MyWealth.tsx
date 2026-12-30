import { useState, type FormEvent } from 'react'
import { useDashboard } from '../lib/useDashboard'
import { adminWrite } from '../lib/api'
import { rp, pct } from '../lib/format'
import { sum } from '../lib/calc'
import { Card, Stat, Loading, ErrorBox, inputCls, btnPrimary } from '../components/ui'

const CATEGORIES = ['Kas / RDN', 'Emas 24K', 'SBN / Sukuk', 'Reksa Dana', 'Properti', 'Lainnya']

export default function MyWealth() {
  const { data, loading, error, reload } = useDashboard()
  const [form, setForm] = useState({ category: CATEGORIES[0], name: '', amount: '', notes: '' })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  if (loading) return <Loading />
  if (error || !data) return <ErrorBox msg={error} />

  const { holdings, wealth } = data
  const saham = sum(holdings.map((h) => h.marketValue))
  const lain = sum(wealth.map((w) => w.amount))
  const total = saham + lain

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setMsg(null)
    try {
      await adminWrite('POST', '/api/wealth', { ...form, amount: Number(form.amount) })
      setForm({ ...form, name: '', amount: '', notes: '' })
      reload()
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Gagal menyimpan')
    } finally {
      setBusy(false)
    }
  }

  async function remove(id: string) {
    if (!window.confirm('Hapus item ini?')) return
    try {
      await adminWrite('DELETE', `/api/wealth?id=${encodeURIComponent(id)}`)
      reload()
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Gagal menghapus')
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">My Wealth</h1>
        <p className="text-sm text-slate-400">Kekayaan bersih: saham dan aset lainnya.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat label="Total kekayaan" value={rp(total)} tone="gold" />
        <Stat label="Saham" value={rp(saham)} sub={total > 0 ? `${pct((saham / total) * 100, 1)} dari total` : ''} />
        <Stat label="Aset lainnya" value={rp(lain)} sub={`${wealth.length} item`} />
      </div>

      <Card title="Daftar aset lainnya">
        <ul className="divide-y divide-slate-800">
          {wealth.map((w) => (
            <li key={w.id} className="flex items-center justify-between py-3 text-sm">
              <span>
                <span className="font-semibold text-slate-100">{w.name}</span>{' '}
                <span className="text-xs text-slate-500">{w.category}{w.notes ? ` • ${w.notes}` : ''}</span>
              </span>
              <span className="flex items-center gap-4">
                <b>{rp(w.amount)}</b>
                <button onClick={() => remove(w.id)} className="text-xs text-rose-400 hover:underline">Hapus</button>
              </span>
            </li>
          ))}
        </ul>
        {wealth.length === 0 && <p className="py-4 text-sm text-slate-500">Belum ada aset lain. Tambahkan lewat form di bawah.</p>}
      </Card>

      <Card title="Tambah aset" sub="Emas, SBN, kas RDN, reksa dana, atau lainnya.">
        <form onSubmit={submit} className="grid grid-cols-1 gap-3 md:grid-cols-5">
          <select className={inputCls} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          <input className={inputCls} placeholder="Nama (mis. Emas Antam 10g)" value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <input className={inputCls} type="number" min="0" placeholder="Nilai (Rp)" value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
          <input className={inputCls} placeholder="Catatan (opsional)" value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <button className={btnPrimary} disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
        </form>
        {msg && <p className="mt-3 text-sm text-rose-400">{msg}</p>}
      </Card>
    </div>
  )
}
