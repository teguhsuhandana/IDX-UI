import { useEffect, useState } from 'react'
import { evaluasiGerbang, isBank, type Tahunan, type Dividen, type Status } from '../lib/gates'
import { useDashboard } from '../lib/useDashboard'
import { Card, Loading, ErrorBox, inputCls } from '../components/ui'
import { rp } from '../lib/format'

const WARNA: Record<Status, string> = {
  LOLOS: 'text-emerald-400', GAGAL: 'text-rose-400', 'BELUM BISA DIUJI': 'text-amber-400'
}

export default function CekSaham() {
  const { data } = useDashboard()
  const [kode, setKode] = useState('')
  const [aktif, setAktif] = useState('')
  const [fund, setFund] = useState<{ tahunan: Tahunan[]; dividen: Dividen[] } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [sbn, setSbn] = useState('7.785')

  const emiten = data?.stocks.find((s) => s.code === aktif)
  const harga = emiten?.close ?? null

  useEffect(() => {
    if (!aktif) return
    setLoading(true); setErr(null)
    fetch(`/api/fundamental?code=${encodeURIComponent(aktif)}`)
      .then((r) => r.json())
      .then((j) => {
        if (j.error) throw new Error(j.error)
        setFund({ tahunan: j.tahunan, dividen: j.dividen })
      })
      .catch((e: unknown) => { setFund(null); setErr(e instanceof Error ? e.message : 'Gagal') })
      .finally(() => setLoading(false))
  }, [aktif])

  function cari(e: React.FormEvent) {
    e.preventDefault()
    setAktif(kode.trim().toUpperCase())
  }

  const hasil = fund ? evaluasiGerbang({ tahunan: fund.tahunan, dividen: fund.dividen, harga, sbnPct: Number(sbn) || 0, bank: isBank(emiten?.industry) }) : null

  return (
    <div className="space-y-6">
      <Card title="Cek gerbang SQP-ID" sub="Data dari Yahoo Finance (sekunder, belum diverifikasi ke laporan resmi). Gerbang tanpa data tampil BELUM BISA DIUJI.">
        <form onSubmit={cari} className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-slate-400">Kode saham
            <input className={`${inputCls} mt-1 w-40`} value={kode} onChange={(e) => setKode(e.target.value.toUpperCase())} placeholder="AKRA" />
          </label>
          <label className="text-xs text-slate-400">Yield SBN 10 th (%)
            <input className={`${inputCls} mt-1 w-40`} value={sbn} onChange={(e) => setSbn(e.target.value)} />
          </label>
          <button className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950">Cek</button>
          {harga != null && <span className="text-xs text-slate-400">Harga terakhir: {rp(harga)}</span>}
        </form>
      </Card>

      {loading && <Loading />}
      {err && <ErrorBox msg={err} />}

      {hasil && fund && (
        <>
          <Card title={`${aktif}: peran ${hasil.ember === 'BELUM' ? 'belum bisa ditentukan' : hasil.ember}`}
            sub={`Jendela data ${hasil.jendela} tahun${hasil.jendelaPenuh ? '' : ' (di bawah jendela penuh: beli diblokir)'}`}>
            {fund.tahunan.length === 0 ? (
              <p className="text-sm text-slate-400">Belum ada data laporan untuk {aktif}. Jalankan workflow "Update Fundamental Tahunan" di GitHub Actions.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-slate-400">
                  <tr className="border-b border-slate-800"><th className="py-2">Gerbang</th><th>Nama</th><th>Status</th><th>Nilai</th><th>Catatan</th></tr>
                </thead>
                <tbody>
                  {hasil.gerbang.map((g) => (
                    <tr key={g.id} className="border-b border-slate-800/60 align-top">
                      <td className="py-2 font-semibold text-amber-400">{g.id}</td>
                      <td className="text-slate-300">{g.nama}</td>
                      <td className={`font-semibold ${WARNA[g.status]}`}>{g.status}</td>
                      <td className="text-slate-300">{g.nilai || '—'}</td>
                      <td className="text-xs text-slate-500">{g.catatan}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
          <Card title="Keputusan" sub="Keputusan butuh skor 10 dimensi dan IRR, yang diisi manual di tab Valuasi & IRR. Gerbang di atas sendiri belum cukup untuk membeli.">
            <p className="text-sm text-slate-400">Beli tidak mungkin bila ada gerbang GAGAL atau BELUM BISA DIUJI, atau jendela data kurang dari 5 tahun.</p>
          </Card>
        </>
      )}
    </div>
  )
}
