import { useState, useEffect } from 'react'
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { useDashboard } from '../lib/useDashboard'
import { rp, rpShort, pct, num, MONTHS } from '../lib/format'
import { Card, Stat, Loading, ErrorBox, inputCls, btnPrimary } from '../components/ui'

type Baris = { bulan: string; harga: number; dividenMasuk: number; lembar: number; kas: number; nilai: number; modalDisetor: number; nilaiTanpa: number; dividenTunai: number }
type Ringkas = { nilaiAkhir: number; nilaiTanpaDrip: number; modalDisetor: number; dividenTotal: number; returnPersen: number; yoc: number; pendapatanBulan: number; lembar: number; cagrHarga: number }
type Hasil = { kode: string; ringkas: Ringkas | null; baris: Baris[]; catatan: string }

export default function Kalkulator() {
  const { data, loading, error } = useDashboard()
  const [kode, setKode] = useState('BBCA')
  const [modal, setModal] = useState('10000000')
  const [bulanan, setBulanan] = useState('1000000')
  const [tahun, setTahun] = useState('5')
  const [hasil, setHasil] = useState<Hasil | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [tabel, setTabel] = useState(false)

  useEffect(() => {
    if (data && !data.stocks.find((s) => s.code === kode)) setKode(data.stocks[0]?.code ?? 'BBCA')
  }, [data, kode])

  if (loading) return <Loading />
  if (error || !data) return <ErrorBox msg={error} />

  async function hitung() {
    setBusy(true); setErr(null); setHasil(null)
    try {
      const q = new URLSearchParams({ code: kode, modal, bulanan, tahun })
      const r = await fetch(`/api/drip?${q}`)
      const j = await r.json()
      if (j.error) throw new Error(j.error)
      setHasil(j)
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Gagal menghitung')
    } finally {
      setBusy(false)
    }
  }

  const seri = (hasil?.baris ?? []).map((b) => ({
    bulan: b.bulan.slice(2),
    DRIP: Math.round(b.nilai),
    'Tanpa DRIP': Math.round(b.nilaiTanpa),
    'Modal disetor': Math.round(b.modalDisetor)
  }))
  const perTahun = new Map<string, number>()
  for (const b of hasil?.baris ?? []) perTahun.set(b.bulan.slice(0, 4), (perTahun.get(b.bulan.slice(0, 4)) ?? 0) + b.dividenMasuk)
  const tahunan = [...perTahun.entries()].map(([t, v]) => ({ tahun: t, dividen: Math.round(v) }))
  const r = hasil?.ringkas

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Kalkulator DRIP & Backtest</h1>
        <p className="text-sm text-slate-400">Dividen dibelikan kembali (DRIP) di harga bulan tanggal ex. Data harga dari Yahoo Finance (sekunder).</p>
      </div>

      <Card>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
          <label className="text-xs text-slate-400">Saham
            <select className={`${inputCls} mt-1`} value={kode} onChange={(e) => setKode(e.target.value)}>
              {data.stocks.map((s) => <option key={s.code} value={s.code}>{s.code} — {s.name}</option>)}
            </select>
          </label>
          <label className="text-xs text-slate-400">Modal awal (Rp)
            <input className={`${inputCls} mt-1`} type="number" value={modal} onChange={(e) => setModal(e.target.value)} />
          </label>
          <label className="text-xs text-slate-400">Setoran per bulan (Rp)
            <input className={`${inputCls} mt-1`} type="number" value={bulanan} onChange={(e) => setBulanan(e.target.value)} />
          </label>
          <label className="text-xs text-slate-400">Riwayat (tahun)
            <select className={`${inputCls} mt-1`} value={tahun} onChange={(e) => setTahun(e.target.value)}>
              {[1, 2, 3, 5, 10, 15, 20].map((t) => <option key={t} value={t}>{t} tahun</option>)}
            </select>
          </label>
          <div className="flex items-end md:col-span-2">
            <button onClick={hitung} disabled={busy} className={`${btnPrimary} w-full`}>{busy ? 'Menghitung…' : 'Hitung DRIP'}</button>
          </div>
        </div>
      </Card>

      {err && <ErrorBox msg={err} />}

      {r && hasil && (
        <>
          <Card title={<span><span className="text-amber-400">{hasil.kode}</span> • hasil backtest</span>} sub={`${hasil.baris.length} bulan • kotor, belum dipotong pajak dividen`}>
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              <Stat label="Nilai portofolio" value={rp(r.nilaiAkhir)} sub={`Return ${pct(r.returnPersen, 2)} terhadap modal disetor`} tone={r.returnPersen >= 0 ? 'pos' : 'neg'} />
              <Stat label="Yield on cost" value={pct(r.yoc, 2)} sub="Dividen 12 bulan / modal disetor" tone="gold" />
              <Stat label="Pendapatan pasif / bulan" value={rp(r.pendapatanBulan)} sub="Rata-rata 12 bulan terakhir" tone="gold" />
              <Stat label="Total dividen diterima" value={rp(r.dividenTotal)} sub={`Tanpa DRIP: ${rp(r.nilaiTanpaDrip)}`} />
              <Stat label="Modal disetor" value={rp(r.modalDisetor)} />
              <Stat label="Saham dimiliki" value={`${num(r.lembar / 100, 0)} lot`} sub={`${num(r.lembar, 0)} lembar`} />
              <Stat label="CAGR harga (historis)" value={pct(r.cagrHarga, 2)} tone={r.cagrHarga >= 0 ? 'pos' : 'neg'} />
              <Stat label="Selisih DRIP vs tanpa DRIP" value={rp(r.nilaiAkhir - r.nilaiTanpaDrip)} sub={r.nilaiAkhir >= r.nilaiTanpaDrip ? "DRIP lebih tinggi" : "DRIP lebih rendah: reinvestasi di harga yang turun"} tone={r.nilaiAkhir >= r.nilaiTanpaDrip ? "pos" : "neg"} />
            </div>
          </Card>

          <Card title="Pertumbuhan kekayaan" sub="DRIP vs tanpa reinvestasi vs modal disetor">
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={seri}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="bulan" stroke="#64748b" fontSize={11} minTickGap={24} />
                  <YAxis stroke="#64748b" fontSize={11} tickFormatter={(x: number) => rpShort(x)} width={80} />
                  <Tooltip formatter={(v) => rp(Number(v))} />
                  <Legend />
                  <Line type="monotone" dataKey="DRIP" stroke="#f59e0b" strokeWidth={2.5} dot={false} />
                  <Line type="monotone" dataKey="Tanpa DRIP" stroke="#38bdf8" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="Modal disetor" stroke="#64748b" strokeDasharray="5 5" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card title="Dividen per tahun" sub="Dividen kotor yang diterima dalam periode simulasi">
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={tahunan}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                  <XAxis dataKey="tahun" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} tickFormatter={(x: number) => rpShort(x)} width={80} />
                  <Tooltip formatter={(v) => rp(Number(v))} />
                  <Bar dataKey="dividen" fill="#34d399" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card title="Rincian bulanan" action={<button onClick={() => setTabel(!tabel)} className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800">{tabel ? 'Sembunyikan' : 'Tampilkan'}</button>}>
            {tabel && (
              <div className="max-h-96 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[#0f1729] uppercase text-slate-400"><tr className="border-b border-slate-800"><th className="py-2">Bulan</th><th className="text-right">Harga</th><th className="text-right">Dividen masuk</th><th className="text-right">Lembar</th><th className="text-right">Kas</th><th className="text-right">Nilai</th></tr></thead>
                  <tbody>
                    {[...hasil.baris].reverse().map((b) => (
                      <tr key={b.bulan} className="border-b border-slate-800/60">
                        <td className="py-2">{b.bulan} <span className="text-slate-500">{MONTHS[Number(b.bulan.slice(5)) - 1]}</span></td>
                        <td className="text-right">{rp(b.harga)}</td>
                        <td className={`text-right ${b.dividenMasuk > 0 ? 'text-emerald-400' : 'text-slate-600'}`}>{b.dividenMasuk > 0 ? rp(b.dividenMasuk) : '—'}</td>
                        <td className="text-right">{num(b.lembar, 0)}</td>
                        <td className="text-right text-slate-400">{rp(b.kas)}</td>
                        <td className="text-right font-semibold">{rp(b.nilai)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {!tabel && <p className="text-sm text-slate-400">Klik Tampilkan untuk melihat setiap bulan.</p>}
          </Card>
          <p className="text-[11px] text-slate-500">{hasil.catatan} Hasil historis tidak menjamin hasil di masa depan.</p>
        </>
      )}
      {!hasil && !busy && !err && <p className="text-sm text-slate-400">Pilih saham dan tekan Hitung DRIP.</p>}
    </div>
  )
}
