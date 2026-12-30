import { useState, type FormEvent } from 'react'
import { adminWrite } from '../lib/api'
import type { Manual } from '../lib/gates'
import { inputCls, btnPrimary } from './ui'

/** Input manual G7 (tata kelola) dan Q1 (ROIC vs WACC rata-rata 5 tahun). Perlu kunci admin. */
export default function FormManual({ kode, awal, onSimpan }: { kode: string; awal: Manual | null; onSimpan: () => void }) {
  const [g7, setG7] = useState<string>(awal?.g7 ?? '')
  const [catatan, setCatatan] = useState<string>(awal?.g7Catatan ?? '')
  const [roic, setRoic] = useState<string>(awal?.roic != null ? String(awal.roic) : '')
  const [wacc, setWacc] = useState<string>(awal?.wacc != null ? String(awal.wacc) : '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  async function simpan(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setMsg(null)
    try {
      await adminWrite('POST', '/api/manual', { kode, g7: g7 || null, g7_catatan: catatan, roic: roic || null, wacc: wacc || null })
      setMsg('Tersimpan.')
      onSimpan()
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Gagal menyimpan')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={simpan} className="mt-6 space-y-3 rounded-xl border border-slate-800 p-4">
      <p className="text-sm font-semibold text-slate-200">Input manual: G7 dan Q1</p>
      <p className="text-xs text-slate-500">G7 dari opini auditor, pihak berelasi, dan sanksi (laporan tahunan). Q1: ROIC dihitung otomatis dari laporan (pajak 22% perkiraan). Isi ROIC hanya untuk menimpa. Bank memakai ROE. WACC diisi manual.</p>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <label className="text-xs text-slate-400">G7 tata kelola
          <select className={`${inputCls} mt-1`} value={g7} onChange={(e) => setG7(e.target.value)}>
            <option value="">Belum diisi</option>
            <option value="LOLOS">LOLOS</option>
            <option value="BERSYARAT">BERSYARAT</option>
            <option value="GAGAL">GAGAL</option>
          </select>
        </label>
        <label className="text-xs text-slate-400 md:col-span-2">Catatan G7
          <input className={`${inputCls} mt-1`} value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="mis. opini WTP, tanpa pihak berelasi material" />
        </label>
        <div />
        <label className="text-xs text-slate-400">ROIC override (%) kosong = otomatis
          <input className={`${inputCls} mt-1`} type="number" step="0.01" value={roic} onChange={(e) => setRoic(e.target.value)} />
        </label>
        <label className="text-xs text-slate-400">WACC (%) wajib untuk Q1 non-bank
          <input className={`${inputCls} mt-1`} type="number" step="0.01" value={wacc} onChange={(e) => setWacc(e.target.value)} />
        </label>
      </div>
      <div className="flex items-center gap-3">
        <button className={btnPrimary} disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
        {msg && <span className="text-xs text-slate-400">{msg}</span>}
      </div>
    </form>
  )
}
