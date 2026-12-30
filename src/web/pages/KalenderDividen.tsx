import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDashboard } from '../lib/useDashboard'
import { rp, pct } from '../lib/format'
import { Card, Stat, Loading, ErrorBox } from '../components/ui'
import { JENIS_LABEL, JENIS_WARNA, type Acara, type Jenis } from '../lib/kalender'

const HARI = ['SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB', 'MIN']
const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const JENIS_LIST: Jenis[] = ['cum', 'ex', 'rec', 'bayar']
const SINGKAT: Record<Jenis, string> = { cum: 'Cum', ex: 'Ex', rec: 'Rec', bayar: 'Bayar' }
const pad = (n: number) => String(n).padStart(2, '0')

export default function KalenderDividen() {
  const now = new Date()
  const hariIni = now.toISOString().slice(0, 10)
  const [ym, setYm] = useState(`${now.getFullYear()}-${pad(now.getMonth() + 1)}`)
  const [acara, setAcara] = useState<Acara[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [hari, setHari] = useState<string | null>(null)
  const [emiten, setEmiten] = useState<string | null>(null)
  const [aktif, setAktif] = useState<Set<Jenis>>(new Set(JENIS_LIST))
  const { data } = useDashboard()

  useEffect(() => {
    setAcara(null); setErr(null)
    fetch(`/api/kalender?bulan=${ym}`).then((r) => r.json()).then((j) => {
      if (j.error) throw new Error(j.error)
      setAcara(j.acara)
    }).catch((e: unknown) => setErr(e instanceof Error ? e.message : 'Gagal'))
  }, [ym])

  const [y, m] = ym.split('-').map(Number) as [number, number]
  const dim = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const offset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7

  const tampil = useMemo(() => (acara ?? []).filter((a) => aktif.has(a.jenis)), [acara, aktif])
  const perHari = useMemo(() => {
    const map = new Map<string, Acara[]>()
    for (const a of tampil) {
      const arr = map.get(a.tanggal) ?? []
      arr.push(a)
      map.set(a.tanggal, arr)
    }
    return map
  }, [tampil])

  const lotPer = new Map((data?.holdings ?? []).map((h) => [h.code, h.lots]))
  const namaEmiten = new Map((data?.stocks ?? []).map((s) => [s.code, s]))
  const bayarBulan = (acara ?? []).filter((a) => a.jenis === 'bayar' && lotPer.has(a.kode))
  const penerimaan = bayarBulan.reduce((acc, a) => acc + (lotPer.get(a.kode) ?? 0) * 100 * a.dps, 0)
  const jumlahBayar = (acara ?? []).filter((a) => a.jenis === 'bayar').length

  const cells: (number | null)[] = [...Array(offset).fill(null), ...Array.from({ length: dim }, (_, i) => i + 1)]
  while (cells.length % 7) cells.push(null)
  const tanggalStr = (d: number) => `${ym}-${pad(d)}`
  const acaraHari = hari ? (perHari.get(hari) ?? []) : []
  const acaraEmiten = emiten ? tampil.filter((a) => a.kode === emiten).sort((a, b) => a.tanggal.localeCompare(b.tanggal)) : []
  const info = emiten ? namaEmiten.get(emiten) : undefined

  function pilihEmiten(kode: string, tanggal?: string) {
    setEmiten(kode)
    if (tanggal) setHari(tanggal)
  }
  function geser(n: number) {
    const d = new Date(Date.UTC(y, m - 1 + n, 1))
    setYm(`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`)
    setHari(null); setEmiten(null)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Kalender Dividen</h1>
        <p className="text-sm text-slate-400">Klik tanggal atau kode emiten. Detail tampil di panel kanan. Cum, recording, dan pembayaran diperkirakan dari ex-date.</p>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat label="Estimasi penerimaan bulan ini" value={rp(penerimaan)} sub={`Dari ${bayarBulan.length} pembayaran untuk saham Anda`} tone="gold" />
        <Stat label="Pembayaran bulan ini" value={String(jumlahBayar)} sub="Seluruh emiten terpantau" />
        <Stat label="Saham Anda" value={String(data?.holdings.length ?? 0)} sub="Dipakai untuk estimasi" />
        <Stat label="Bulan dipilih" value={`${NAMA_BULAN[m - 1]} ${y}`} sub={ym > hariIni.slice(0, 7) ? 'Perkiraan dari tahun lalu' : 'Data historis tercatat'} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button onClick={() => geser(-1)} className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm hover:bg-slate-800">‹</button>
          <span className="min-w-[180px] text-center text-lg font-semibold">{NAMA_BULAN[m - 1]} {y}</span>
          <button onClick={() => geser(1)} className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm hover:bg-slate-800">›</button>
          <button onClick={() => { setYm(`${now.getFullYear()}-${pad(now.getMonth() + 1)}`); setHari(hariIni); setEmiten(null) }}
            className="ml-2 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950">Hari ini</button>
        </div>
        <div className="flex flex-wrap gap-2">
          {JENIS_LIST.map((j) => (
            <button key={j} onClick={() => setAktif((s) => { const n = new Set(s); if (n.has(j)) n.delete(j); else n.add(j); return n })}
              className={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${aktif.has(j) ? 'border-slate-600 text-slate-100' : 'border-slate-800 text-slate-600'}`}>
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: JENIS_WARNA[j] }} />{JENIS_LABEL[j]}
            </button>
          ))}
        </div>
      </div>

      {err && <ErrorBox msg={err} />}
      {!acara && !err && <Loading />}

      {acara && (
        <div className="grid gap-4 xl:grid-cols-3">
          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-[#0f1729] xl:col-span-2">
            <div className="grid grid-cols-7 border-b border-slate-800 text-center text-[11px] font-semibold tracking-wider text-slate-400">
              {HARI.map((h) => <div key={h} className="py-2">{h}</div>)}
            </div>
            <div className="grid grid-cols-7">
              {cells.map((d, i) => {
                if (d === null) return <div key={i} className="min-h-[110px] border-b border-r border-slate-800/60 bg-[#0b111e]" />
                const t = tanggalStr(d)
                const list = perHari.get(t) ?? []
                const terpilih = hari === t
                return (
                  <div key={i} onClick={() => { setHari(t); setEmiten(null) }}
                    className={`min-h-[110px] cursor-pointer border-b border-r border-slate-800/60 p-1.5 text-left transition hover:bg-slate-800/40 ${terpilih ? 'bg-amber-500/10 ring-1 ring-amber-500' : ''}`}>
                    <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${t === hariIni ? 'bg-amber-500 text-slate-950' : 'text-slate-300'}`}>{d}</span>
                    <div className="mt-1 space-y-1">
                      {list.slice(0, 3).map((a, j) => (
                        <button key={j} onClick={(e) => { e.stopPropagation(); pilihEmiten(a.kode, t) }}
                          className="flex w-full items-center gap-1 truncate rounded px-1 py-0.5 text-left text-[11px] hover:brightness-125"
                          style={{ background: JENIS_WARNA[a.jenis] + '22', color: JENIS_WARNA[a.jenis] }}>
                          <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: JENIS_WARNA[a.jenis] }} />
                          <span className="truncate font-semibold">{a.kode}</span>
                          <span className="ml-auto shrink-0 opacity-80">{SINGKAT[a.jenis]}</span>
                        </button>
                      ))}
                      {list.length > 3 && <div className="text-[10px] text-slate-500">+{list.length - 3} lainnya</div>}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="space-y-4">
            {emiten ? (
              <Card
                title={<span className="flex items-center gap-2"><span className="text-amber-400">{emiten}</span><span className="text-xs font-normal text-slate-400">{info?.name ?? ''}</span></span>}
                sub={`${info?.sector ?? ''} • harga ${info ? rp(info.close) : '—'}`}
                action={<button onClick={() => setEmiten(null)} className="rounded-lg border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800">Tutup</button>}>
                <div className="space-y-3">
                  {acaraEmiten.length === 0 && <p className="text-sm text-slate-400">Tidak ada acara untuk {emiten} di bulan ini.</p>}
                  {acaraEmiten.map((a, i) => (
                    <div key={i} className="rounded-xl border border-slate-800 p-3" style={{ borderLeft: `3px solid ${JENIS_WARNA[a.jenis]}` }}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold" style={{ color: JENIS_WARNA[a.jenis] }}>{JENIS_LABEL[a.jenis]}</span>
                        <span className="text-slate-300">{a.tanggal}</span>
                      </div>
                      <div className="mt-1 text-xs text-slate-400">Dividen per saham {rp(a.dps)} • ex-date {a.exDate} • {a.sumber === 'historis' ? 'data historis' : 'perkiraan'}</div>
                      {lotPer.get(emiten) && (a.jenis === 'ex' || a.jenis === 'bayar') && (
                        <div className="mt-2 rounded-lg bg-emerald-500/10 px-2 py-1 text-xs text-emerald-300">
                          Anda {lotPer.get(emiten)} lot → {rp((lotPer.get(emiten) ?? 0) * 100 * a.dps)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex flex-wrap gap-3 text-xs">
                  {hari && <button onClick={() => setEmiten(null)} className="text-amber-400 hover:underline">← Kembali ke {hari}</button>}
                  <Link to={`/saham/${emiten}`} className="text-slate-400 hover:underline">Halaman lengkap saham →</Link>
                </div>
              </Card>
            ) : (
              <Card title={hari ? new Date(hari + 'T00:00:00Z').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : 'Pilih tanggal'}
                sub={hari ? `${acaraHari.length} acara. Klik kode untuk detail emiten.` : 'Klik tanggal di kalender untuk melihat acara hari itu.'}>
                {hari && acaraHari.length === 0 && <p className="text-sm text-slate-400">Tidak ada acara pada tanggal ini.</p>}
                <ul className="space-y-2">
                  {acaraHari.map((a, i) => (
                    <li key={i}>
                      <button onClick={() => pilihEmiten(a.kode)} className="flex w-full items-center justify-between rounded-xl border border-slate-800 px-3 py-2 text-left hover:bg-slate-800/50" style={{ borderLeft: `3px solid ${JENIS_WARNA[a.jenis]}` }}>
                        <span className="font-bold text-amber-400">{a.kode}</span>
                        <span className="text-xs" style={{ color: JENIS_WARNA[a.jenis] }}>{JENIS_LABEL[a.jenis]} • {rp(a.dps)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        </div>
      )}

      <p className="text-[11px] text-slate-500">Estimasi penerimaan kotor, sebelum pajak dividen. Jadwal resmi ada di pengumuman BEI.</p>
    </div>
  )
}
