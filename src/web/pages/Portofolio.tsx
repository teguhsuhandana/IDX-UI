import { useEffect, useState, type FormEvent } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts'
import { useDashboard } from '../lib/useDashboard'
import { adminWrite } from '../lib/api'
import { rp, rpShort, pct, num, todayIso, MONTHS } from '../lib/format'
import { monthlyProjection, sum } from '../lib/calc'
import { ringkasan, hhi } from '../lib/portfolio'
import { modalDibutuhkan } from '../lib/sqp'
import { Card, Stat, Loading, ErrorBox, inputCls, btnPrimary } from '../components/ui'
import { PALET } from './Beranda'

const TABS = [
  ['ringkasan', 'Ringkasan'], ['performa', 'Performa'], ['holdings', 'Holdings'], ['dividen', 'Dividen'],
  ['kesehatan', 'Kesehatan'], ['target', 'Target'], ['transaksi', 'Transaksi']
] as const
type TabId = typeof TABS[number][0]

export default function Portofolio() {
  const { data, loading, error, reload } = useDashboard()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as TabId) || 'ringkasan'
  if (loading) return <Loading />
  if (error || !data) return <ErrorBox msg={error} />

  const hariIni = todayIso()
  const r = ringkasan(data.holdings, data.riwayatDividen, hariIni)
  const sakit = (x: number, d = 2) => (Number.isFinite(x) ? pct(x, d) : '—')

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Portofolio</h1>
        <p className="text-sm text-slate-400">{data.holdings.length} posisi • data harga Yahoo • dividen sejak tanggal beli</p>
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-xl border border-slate-800 bg-[#0b111e] p-1">
        {TABS.map(([id, label]) => (
          <button key={id} onClick={() => setParams({ tab: id })}
            className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium ${tab === id ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'ringkasan' && <TabRingkasan d={data} r={r} sakit={sakit} />}
      {tab === 'performa' && <TabPerforma d={data} r={r} sakit={sakit} />}
      {tab === 'holdings' && <TabHoldings d={data} r={r} />}
      {tab === 'dividen' && <TabDividen d={data} r={r} />}
      {tab === 'kesehatan' && <TabKesehatan d={data} />}
      {tab === 'target' && <TabTarget est={r.est} />}
      {tab === 'transaksi' && <TabTransaksi d={data} reload={reload} />}
    </div>
  )
}

type RR = ReturnType<typeof ringkasan>

function KartuRingkasan({ r, sakit }: { r: RR; sakit: (x: number, d?: number) => string }) {
  return (
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
      <Stat label="Nilai portofolio" value={rp(r.mv)} sub={`Gain/loss ${rp(r.gain)} (${sakit(r.gainPct)})`} tone={r.gain >= 0 ? 'pos' : 'neg'} />
      <Stat label="Modal (cost basis)" value={rp(r.cost)} sub="Total harga beli" />
      <Stat label="Rata-rata dividend yield" value={sakit(r.yieldPasar)} sub={`Yield on cost ${sakit(r.yieldCost)}`} tone="gold" />
      <Stat label="ROI (termasuk dividen)" value={sakit(r.roi)} sub={`Dividen diterima ${rp(r.diterima)}`} tone={r.roi >= 0 ? 'pos' : 'neg'} />
      <Stat label="Est. pasif / tahun" value={rp(r.est)} sub="Dari dividen 12 bulan terakhir" tone="gold" />
      <Stat label="Rata-rata / bulan" value={rp(r.perBulan)} />
      <Stat label="Mesin / hari" value={rp(r.perHari)} sub="Pendapatan pasif per hari" />
      <Stat label="Mesin / jam" value={rp(r.perJam)} sub={`Per menit ${rp(r.perMenit)}`} />
      <Stat label="Floating vs modal" value={sakit(r.drawdownModal)} sub="Bukan drawdown historis" tone={r.drawdownModal < 0 ? 'neg' : 'pos'} />
      <Stat label="XIRR tahunan" value={Number.isFinite(r.xirr) ? sakit(r.xirr) : '—'} sub="Dari tanggal beli dan dividen" tone={Number.isFinite(r.xirr) && r.xirr >= 0 ? 'pos' : 'neg'} />
    </div>
  )
}

function TabRingkasan({ d, r, sakit }: { d: import('../lib/api').Dashboard; r: RR; sakit: (x: number, d?: number) => string }) {
  const sektorMap = new Map<string, number>()
  for (const h of d.holdings) sektorMap.set(h.sector || 'Lainnya', (sektorMap.get(h.sector || 'Lainnya') ?? 0) + h.marketValue)
  const sektor = [...sektorMap.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
  const proj = monthlyProjection(d.holdings)
  const maxM = Math.max(1, ...proj)
  return (
    <div className="space-y-6">
      <KartuRingkasan r={r} sakit={sakit} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Komposisi sektor" className="lg:col-span-1">
          <div className="h-52"><ResponsiveContainer width="100%" height="100%"><PieChart>
            <Pie data={sektor} dataKey="value" nameKey="name" innerRadius={50} outerRadius={85} paddingAngle={2}>
              {sektor.map((_, i) => <Cell key={i} fill={PALET[i % PALET.length]} />)}
            </Pie>
            <Tooltip formatter={(v) => rp(Number(v))} />
          </PieChart></ResponsiveContainer></div>
          <ul className="mt-3 space-y-1 text-xs">
            {sektor.map((s, i) => (
              <li key={s.name} className="flex justify-between"><span className="flex items-center gap-2"><span className="inline-block h-2 w-2 rounded-full" style={{ background: PALET[i % PALET.length] }} />{s.name}</span><span className="text-slate-400">{pct((s.value / r.mv) * 100, 1)}</span></li>
            ))}
          </ul>
        </Card>
        <Card title="Proyeksi dividen per bulan" sub="Perkiraan dari dividen 12 bulan terakhir" className="lg:col-span-2">
          <div className="flex h-52 items-end gap-2">
            {proj.map((v, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[10px] text-slate-400">{v > 0 ? rpShort(v) : ''}</span>
                <div className="w-full rounded-t bg-amber-500/80" style={{ height: `${(v / maxM) * 100}%`, minHeight: v > 0 ? 4 : 0 }} />
                <span className="text-[11px] text-slate-500">{MONTHS[i]}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}

function TabPerforma({ d, r, sakit }: { d: import('../lib/api').Dashboard; r: RR; sakit: (x: number, d?: number) => string }) {
  const perTahun = new Map<string, number>()
  for (const e of d.riwayatDividen) {
    const y = e.tanggal.slice(0, 4)
    perTahun.set(y, (perTahun.get(y) ?? 0) + e.nilai)
  }
  const tahunan = [...perTahun.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([tahun, nilai]) => ({ tahun, nilai }))
  return (
    <div className="space-y-6">
      <KartuRingkasan r={r} sakit={sakit} />
      <Card title="Dividen diterima per tahun" sub="Dihitung dari ex-date sejak tanggal beli. Perkiraan, bukan catatan rekening.">
        {tahunan.length === 0 ? <p className="text-sm text-slate-400">Belum ada dividen tercatat sejak tanggal beli.</p> : (
          <div className="h-56"><ResponsiveContainer width="100%" height="100%"><BarChart data={tahunan}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
            <XAxis dataKey="tahun" stroke="#64748b" fontSize={12} />
            <YAxis stroke="#64748b" fontSize={11} tickFormatter={(x: number) => rpShort(x)} width={72} />
            <Tooltip formatter={(v) => rp(Number(v))} />
            <Bar dataKey="nilai" fill="#f59e0b" radius={[6, 6, 0, 0]} />
          </BarChart></ResponsiveContainer></div>
        )}
      </Card>
      <Card title="Catatan data" sub="Yang bisa dan belum bisa dihitung">
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-300">
          <li>Drawdown maksimum dan TWR memerlukan riwayat harga harian. Belum tersedia, jadi tidak ditampilkan.</li>
          <li>Floating vs modal adalah posisi saat ini dibanding modal, bukan penurunan dari puncak.</li>
          <li>XIRR memakai tanggal beli, dividen ex-date, dan nilai hari ini. Akurasinya bergantung pada tanggal beli yang Anda isi.</li>
        </ul>
      </Card>
    </div>
  )
}

function TabHoldings({ d, r }: { d: import('../lib/api').Dashboard; r: RR }) {
  const rows = [...d.holdings].sort((a, b) => b.marketValue - a.marketValue)
  return (
    <Card title="Holdings" sub="Bobot dihitung dari nilai pasar. Klik kode untuk detail saham.">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-400"><tr className="border-b border-slate-800">
            <th className="py-2">Kode</th><th>Sektor</th><th className="text-right">Lot</th><th className="text-right">Harga beli</th><th className="text-right">Harga kini</th>
            <th className="text-right">Nilai</th><th className="text-right">Bobot</th><th className="text-right">Gain/loss</th><th className="text-right">Yield on cost</th><th className="text-right">Dividen/thn</th><th className="text-right">Kontribusi</th>
          </tr></thead>
          <tbody>
            {rows.map((h) => (
              <tr key={h.id} className="border-b border-slate-800/60">
                <td className="py-2"><Link to={`/saham/${h.code}`} className="font-semibold text-amber-400 hover:underline">{h.code}</Link></td>
                <td className="text-slate-400">{h.sector}</td>
                <td className="text-right">{h.lots}</td>
                <td className="text-right">{rp(h.avgPrice)}</td>
                <td className="text-right">{rp(h.close)}</td>
                <td className="text-right">{rp(h.marketValue)}</td>
                <td className="text-right">{pct((h.marketValue / r.mv) * 100, 1)}</td>
                <td className={`text-right ${h.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{pct(h.pnlPct)}</td>
                <td className="text-right">{pct(h.yoc)}</td>
                <td className="text-right">{rp(h.estDivYear)}</td>
                <td className="text-right">{pct((h.estDivYear / (r.est || 1)) * 100, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function TabDividen({ d, r }: { d: import('../lib/api').Dashboard; r: RR }) {
  const proj = monthlyProjection(d.holdings)
  const maxM = Math.max(1, ...proj)
  const riwayat = [...d.riwayatDividen].reverse().slice(0, 100)
  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Proyeksi per bulan" sub="Perkiraan, bukan jadwal resmi">
          <div className="flex h-52 items-end gap-2">
            {proj.map((v, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[10px] text-slate-400">{v > 0 ? rpShort(v) : ''}</span>
                <div className="w-full rounded-t bg-emerald-500/80" style={{ height: `${(v / maxM) * 100}%`, minHeight: v > 0 ? 4 : 0 }} />
                <span className="text-[11px] text-slate-500">{MONTHS[i]}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Dividen per saham" sub={`Total estimasi ${rp(r.est)} per tahun`}>
          <ul className="divide-y divide-slate-800 text-sm">
            {[...d.holdings].sort((a, b) => b.estDivYear - a.estDivYear).map((h) => (
              <li key={h.id} className="flex justify-between py-2"><span className="font-semibold text-amber-400">{h.code}</span><span>{rp(h.estDivYear)} <span className="text-xs text-slate-500">({h.divMonths.join(', ') || '—'})</span></span></li>
            ))}
          </ul>
        </Card>
      </div>
      <Card title="Riwayat dividen sejak beli" sub="100 kejadian terbaru. Nilai = dividen per saham x jumlah saham.">
        {riwayat.length === 0 ? <p className="text-sm text-slate-400">Belum ada riwayat.</p> : (
          <table className="w-full text-left text-sm"><thead className="text-xs uppercase text-slate-400"><tr className="border-b border-slate-800"><th className="py-2">Tanggal ex</th><th>Kode</th><th className="text-right">Nilai diterima</th></tr></thead>
            <tbody>{riwayat.map((e, i) => (<tr key={i} className="border-b border-slate-800/60"><td className="py-2">{e.tanggal}</td><td className="text-amber-400">{e.kode}</td><td className="text-right">{rp(e.nilai)}</td></tr>))}</tbody></table>
        )}
      </Card>
    </div>
  )
}

function TabKesehatan({ d }: { d: import('../lib/api').Dashboard }) {
  const [scr, setScr] = useState<{ hasil: { kode: string; gagal: string[]; belum: string[]; lolosOtomatis: boolean }[] } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    fetch('/api/screener').then((r) => r.json()).then((j) => { if (j.error) throw new Error(j.error); setScr(j) }).catch((e: unknown) => setErr(e instanceof Error ? e.message : 'Gagal'))
  }, [])
  const mv = sum(d.holdings.map((h) => h.marketValue))
  const est = sum(d.holdings.map((h) => h.estDivYear))
  const bobot = d.holdings.map((h) => h.marketValue / (mv || 1))
  const sektorSet = [...new Set(d.holdings.map((h) => h.sector))]
  const sektorBobot = sektorSet.map((s) => sum(d.holdings.filter((h) => h.sector === s).map((h) => h.marketValue)) / (mv || 1))
  const top = [...bobot].sort((a, b) => b - a)
  const top3 = sum(top.slice(0, 3)) * 100
  const hSaham = hhi(bobot)
  const hSektor = hhi(sektorBobot)
  const kodeGagal = new Map((scr?.hasil ?? []).map((x) => [x.kode, x]))
  const estRisiko = sum(d.holdings.filter((h) => (kodeGagal.get(h.code)?.gagal.length ?? 0) > 0).map((h) => h.estDivYear))
  const pRisiko = est > 0 ? (estRisiko / est) * 100 : 0
  const label = (x: number, lo: number, hi: number) => (x <= lo ? 'Tersebar' : x <= hi ? 'Cukup' : 'Terkonsentrasi')
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat label="Jumlah saham" value={String(d.holdings.length)} sub={`${new Set(d.holdings.map((h) => h.sector)).size} sektor`} />
        <Stat label="Bobot 3 saham terbesar" value={pct(top3, 1)} sub={label(top3, 40, 60)} tone={top3 > 60 ? 'neg' : 'pos'} />
        <Stat label="Konsentrasi saham (HHI)" value={num(hSaham, 0)} sub="Di bawah 1.500 = tersebar" tone={hSaham > 2500 ? 'neg' : 'pos'} />
        <Stat label="Konsentrasi sektor (HHI)" value={num(hSektor, 0)} sub="Di bawah 2.500 = cukup beragam" tone={hSektor > 2500 ? 'neg' : 'pos'} />
      </div>
      <Card title="Dividen dari saham yang gagal gerbang" sub="Saham dengan minimal satu gerbang SQP-ID yang gagal, dari data Yahoo (sekunder).">
        {err && <ErrorBox msg={err} />}
        {!scr && !err && <Loading />}
        {scr && (
          <div className="space-y-2 text-sm">
            <p>{rp(estRisiko)} dari {rp(est)} dividen per tahun ({pct(pRisiko, 1)}) berasal dari saham yang gagal satu atau lebih gerbang.</p>
            <p className="text-xs text-slate-500">Saham tanpa data laporan tidak dihitung sebagai gagal, tapi juga tidak dinyatakan aman.</p>
          </div>
        )}
      </Card>
      <Card title="Bobot per saham" sub="Batas indikatif: satu saham sebaiknya tidak lebih dari 20% (pedoman Tahap 8).">
        <div className="space-y-2">
          {[...d.holdings].sort((a, b) => b.marketValue - a.marketValue).map((h) => {
            const w = (h.marketValue / (mv || 1)) * 100
            return (
              <div key={h.id} className="flex items-center gap-3 text-sm">
                <span className="w-16 font-semibold text-amber-400">{h.code}</span>
                <div className="h-2 flex-1 rounded bg-slate-800"><div className={`h-2 rounded ${w > 20 ? 'bg-rose-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, w)}%` }} /></div>
                <span className="w-16 text-right text-slate-300">{pct(w, 1)}</span>
              </div>
            )
          })}
        </div>
      </Card>
    </div>
  )
}

function TabTarget({ est }: { est: number }) {
  const [target, setTarget] = useState(() => Number(localStorage.getItem('nd_target_tahunan') || '30000000'))
  const [yld, setYld] = useState('8')
  const pct1 = target > 0 ? Math.min(100, (est / target) * 100) : 0
  const butuh = modalDibutuhkan(target / 12, Number(yld) || 0, 10)
  return (
    <div className="space-y-6">
      <Card title="Target dividen tahunan" sub="Disimpan di browser ini. Hitungan modal memakai rumus pedoman (pajak 10%).">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <label className="text-xs text-slate-400">Target dividen bersih / tahun (Rp)
            <input className={`${inputCls} mt-1`} type="number" value={target} onChange={(e) => { const v = Number(e.target.value) || 0; setTarget(v); localStorage.setItem('nd_target_tahunan', String(v)) }} />
          </label>
          <label className="text-xs text-slate-400">Yield kotor (%/tahun)
            <input className={`${inputCls} mt-1`} value={yld} onChange={(e) => setYld(e.target.value)} />
          </label>
        </div>
      </Card>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat label="Estimasi dividen / tahun" value={rp(est)} tone="gold" />
        <Stat label="Progres ke target" value={pct(pct1, 1)} sub={`Target ${rp(target)}`} />
        <Stat label="Modal yang dibutuhkan" value={rp(butuh)} sub="Pada yield kotor di atas" />
        <Stat label="Kekurangan dividen" value={rp(Math.max(0, target - est))} sub="Per tahun" tone={est >= target ? 'pos' : 'neg'} />
      </div>
      <Card title="Progres">
        <div className="h-3 rounded bg-slate-800"><div className="h-3 rounded bg-emerald-500" style={{ width: `${pct1}%` }} /></div>
        <p className="mt-3 text-xs text-slate-500">Target contoh. Simulasi pensiun lengkap ada di menu Framework → Rencana Pensiun.</p>
      </Card>
    </div>
  )
}

function TabTransaksi({ d, reload }: { d: import('../lib/api').Dashboard; reload: () => void }) {
  const [form, setForm] = useState({ stock_code: '', lots: '', avg_price: '', buy_date: todayIso(), portfolio_name: 'PENSIUN' })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const picked = d.stocks.find((s) => s.code === form.stock_code.trim().toUpperCase())

  async function submit(e: FormEvent) {
    e.preventDefault()
    setMsg(null)
    if (!picked) { setMsg('Kode tidak dikenal. Pilih dari saran.'); return }
    setBusy(true)
    try {
      await adminWrite('POST', '/api/portfolio', { ...form, stock_code: picked.code, lots: Number(form.lots), avg_price: Number(form.avg_price) })
      setForm({ ...form, stock_code: '', lots: '', avg_price: '' })
      reload()
    } catch (err) { setMsg(err instanceof Error ? err.message : 'Gagal menyimpan') } finally { setBusy(false) }
  }
  async function remove(id: string, code: string) {
    if (!window.confirm(`Hapus ${code} dari portofolio?`)) return
    try { await adminWrite('DELETE', `/api/portfolio?id=${encodeURIComponent(id)}`); reload() } catch (err) { window.alert(err instanceof Error ? err.message : 'Gagal') }
  }
  const rows = [...d.holdings].sort((a, b) => (b.buyDate || '').localeCompare(a.buyDate || ''))
  return (
    <div className="space-y-6">
      <Card title="Riwayat transaksi" sub="Setiap posisi dicatat dengan tanggal beli. Dipakai untuk ROI dan XIRR.">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-400"><tr className="border-b border-slate-800"><th className="py-2">Tanggal beli</th><th>Kode</th><th className="text-right">Lot</th><th className="text-right">Harga beli</th><th className="text-right">Biaya total</th><th />
            </tr></thead>
            <tbody>
              {rows.map((h) => (
                <tr key={h.id} className="border-b border-slate-800/60">
                  <td className="py-2">{h.buyDate || '—'}</td><td className="font-semibold text-amber-400">{h.code}</td>
                  <td className="text-right">{h.lots}</td><td className="text-right">{rp(h.avgPrice)}</td><td className="text-right">{rp(h.costBasis)}</td>
                  <td className="text-right"><button onClick={() => remove(h.id, h.code)} className="text-xs text-rose-400 hover:underline">Hapus</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Belum ada transaksi.</p>}
        </div>
      </Card>
      <Card title="Tambah transaksi" sub="Pilih kode dari saran. Mengubah data butuh kunci admin.">
        <datalist id="kode-saham-tx">{d.stocks.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</datalist>
        <form onSubmit={submit} className="grid grid-cols-1 gap-3 md:grid-cols-6">
          <div>
            <input className={inputCls} list="kode-saham-tx" autoComplete="off" placeholder="Kode" value={form.stock_code}
              onChange={(e) => setForm({ ...form, stock_code: e.target.value.toUpperCase() })} required />
            <p className={`mt-1 text-[11px] ${picked ? 'text-emerald-400' : 'text-slate-500'}`}>{picked ? `${picked.name} • ${rp(picked.close)}` : 'Ketik kode, pilih dari saran'}</p>
          </div>
          <input className={inputCls} type="number" min="1" placeholder="Lot" value={form.lots} onChange={(e) => setForm({ ...form, lots: e.target.value })} required />
          <input className={inputCls} type="number" min="1" placeholder="Harga beli" value={form.avg_price} onChange={(e) => setForm({ ...form, avg_price: e.target.value })} required />
          <input className={inputCls} type="date" value={form.buy_date} onChange={(e) => setForm({ ...form, buy_date: e.target.value })} />
          <input className={inputCls} placeholder="Portofolio" value={form.portfolio_name} onChange={(e) => setForm({ ...form, portfolio_name: e.target.value })} />
          <button className={btnPrimary} disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
        </form>
        {msg && <p className="mt-3 text-sm text-rose-400">{msg}</p>}
      </Card>
    </div>
  )
}
