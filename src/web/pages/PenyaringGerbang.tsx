import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, Stat, Loading, ErrorBox } from '../components/ui'

type Gerbang = { id: string; nama: string; status: string; nilai: string; catatan: string }
type Hasil = {
  kode: string; nama: string; sektor: string; harga: number | null; bank: boolean
  jendelaPenuh: boolean; ember: string; gerbang: Gerbang[]; gagal: string[]; belum: string[]; lolosOtomatis: boolean
  dataQualityComplete?: boolean; dataQualityIssues?: string[]
}
type Data = {
  sumber: string
  ringkasan: { diuji: number; jendelaPenuh: number; lolosOtomatis: number; lolosLengkap: number; gagalSatu: number; dataQualityIncomplete?: number }
  distribusi: Record<string, { LOLOS: number; GAGAL: number; BELUM: number }>
  hasil: Hasil[]
}

export default function PenyaringGerbang() {
  const [d, setD] = useState<Data | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    fetch('/api/screener').then((r) => r.json()).then((j) => {
      if (j.error) throw new Error(j.error)
      setD(j)
    }).catch((e: unknown) => setErr(e instanceof Error ? e.message : 'Gagal'))
  }, [])
  if (err) return <ErrorBox msg={err} />
  if (!d) return <Loading />

  const lolos = d.hasil.filter((h) => h.lolosOtomatis).sort((a, b) => a.kode.localeCompare(b.kode))
  const satuGagal = d.hasil.filter((h) => h.gagal.length === 1 && h.jendelaPenuh)
    .sort((a, b) => a.gagal[0]!.localeCompare(b.gagal[0]!) || a.kode.localeCompare(b.kode))
  const urutanGerbang = ['G1', 'G3', 'G4', 'G5', 'G6', 'Q2', 'Q3', 'Q4']
  const namaPeran: Record<string, string> = { A: 'Penghasil Dividen', B: 'Pertumbuhan Berkualitas', C: 'Siklikal', BELUM: '—' }

  return (
    <div className="space-y-6">
      <Card title="Penyaring gerbang otomatis" sub={d.sumber}>
        <div className="mb-3 text-right"><Link to="/sqp-id-v83" className="text-xs text-amber-400 hover:underline">Buka workbench SQP-ID V8.3 →</Link></div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Stat label="Emiten diuji" value={String(d.ringkasan.diuji)} sub="Punya data laporan" />
          <Stat label="Jendela penuh (4 th)" value={String(d.ringkasan.jendelaPenuh)} sub="Syarat minimum untuk beli" />
          <Stat label="Lolos semua gerbang otomatis" value={String(d.ringkasan.lolosOtomatis)} tone={d.ringkasan.lolosOtomatis > 0 ? 'pos' : 'neg'} sub="Masih perlu G7 dan Q1 manual" />
          <Stat label="Lolos lengkap (termasuk G7 & Q1)" value={String(d.ringkasan.lolosLengkap)} tone={d.ringkasan.lolosLengkap > 0 ? "pos" : "neg"} sub="Semua gerbang lolos" />
          <Stat label="Data belum terverifikasi" value={String(d.ringkasan.dataQualityIncomplete ?? 0)} tone="gold" sub="Belum boleh diberi verdict finansial" />
          <Stat label="Gagal tepat satu gerbang" value={String(d.ringkasan.gagalSatu)} tone="gold" sub="Kandidat untuk ditinjau" />
          {(d.ringkasan.dataQualityIncomplete ?? 0) > 0 && <p className="col-span-full rounded-lg border border-amber-700/60 bg-amber-950/20 p-3 text-sm text-amber-200">Sebagian data Yahoo belum memiliki bukti mata uang, skala, basis laporan, status audit, atau penyesuaian aksi korporasi. Sistem menahan LOLOS/GAGAL sampai metadata tersebut tersedia; angka yang belum jelas tidak ditebak.</p>}
        </div>
      </Card>

      <Card title={`Lolos semua gerbang otomatis (${lolos.length})`} sub="Lolos G1, G3, G4, G5, G6, Q2, Q3, Q4, dan punya peran. G7 (tata kelola) dan Q1 (ROIC) wajib dicek manual sebelum beli.">
        {lolos.length === 0 ? (
          <p className="text-sm text-slate-400">Belum ada emiten yang lolos semua gerbang otomatis. Lihat distribusi di bawah untuk tahu gerbang mana yang paling banyak menggagalkan.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-400"><tr className="border-b border-slate-800"><th className="py-2">Kode</th><th>Sektor</th><th>Peran</th><th className="text-right">Harga</th><th>Catatan G1 / G3</th></tr></thead>
              <tbody>
                {lolos.map((h) => (
                  <tr key={h.kode} className="border-b border-slate-800/60">
                    <td className="py-2"><Link to={`/saham/${h.kode}`} className="font-semibold text-amber-400 hover:underline">{h.kode}</Link></td>
                    <td className="text-slate-400">{h.sektor}</td>
                    <td className="text-slate-300">{namaPeran[h.ember] ?? h.ember}</td>
                    <td className="text-right">{h.harga ? h.harga.toLocaleString('id-ID') : '—'}</td>
                    <td className="text-xs text-slate-500">{h.gerbang.find((g) => g.id === 'G1')?.nilai} • {h.gerbang.find((g) => g.id === 'G3')?.nilai}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title={`Gagal tepat satu gerbang (${satuGagal.length})`} sub="Hanya gagal di satu gerbang. Layak ditinjau manual, bukan dibeli otomatis.">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-400"><tr className="border-b border-slate-800"><th className="py-2">Kode</th><th>Gagal di</th><th>Nilai</th><th>Sektor</th></tr></thead>
            <tbody>
              {satuGagal.slice(0, 200).map((h) => {
                const g = h.gerbang.find((x) => x.id === h.gagal[0])
                return (
                  <tr key={h.kode} className="border-b border-slate-800/60">
                    <td className="py-2"><Link to={`/saham/${h.kode}`} className="font-semibold text-amber-400 hover:underline">{h.kode}</Link></td>
                    <td className="text-rose-400">{g?.id} • {g?.nama}</td>
                    <td className="text-slate-300">{g?.nilai || '—'}</td>
                    <td className="text-slate-400">{h.sektor}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Distribusi per gerbang" sub="Berapa emiten yang lolos, gagal, atau belum bisa diuji pada tiap gerbang.">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-400"><tr className="border-b border-slate-800"><th className="py-2">Gerbang</th><th className="text-right">Lolos</th><th className="text-right">Gagal</th><th className="text-right">Belum</th></tr></thead>
            <tbody>
              {urutanGerbang.map((id) => {
                const x = d.distribusi[id] ?? { LOLOS: 0, GAGAL: 0, BELUM: 0 }
                return (
                  <tr key={id} className="border-b border-slate-800/60">
                    <td className="py-2 font-semibold text-amber-400">{id}</td>
                    <td className="text-right text-emerald-400">{x.LOLOS}</td>
                    <td className="text-right text-rose-400">{x.GAGAL}</td>
                    <td className="text-right text-amber-400">{x.BELUM}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
