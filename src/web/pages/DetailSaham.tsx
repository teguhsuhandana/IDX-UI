import { useParams, Link } from 'react-router-dom'
import { useState } from 'react'
import { useDashboard } from '../lib/useDashboard'
import { useWatchlist } from '../lib/useWatchlist'
import { useFundamental } from '../lib/useFundamental'
import { evaluasiGerbang, isBank, type Status } from '../lib/gates'
import FormManual from '../components/FormManual'
import { rp, pct, num } from '../lib/format'
import { Card, Stat, Loading, ErrorBox } from '../components/ui'

const WARNA: Record<Status, string> = { LOLOS: 'text-emerald-400', GAGAL: 'text-rose-400', 'BELUM BISA DIUJI': 'text-amber-400' }
const juta = (x: number | null) => (x == null ? '—' : num(x / 1e9, 1) + ' M')

export default function DetailSaham() {
  const { kode: raw = '' } = useParams()
  const kode = raw.toUpperCase()
  const { data, loading, error } = useDashboard()
  const fund = useFundamental(kode)
  const { watch, toggle } = useWatchlist()
  const [sbn, setSbn] = useState('7.785')

  if (loading) return <Loading />
  if (error || !data) return <ErrorBox msg={error} />
  const s = data.stocks.find((x) => x.code === kode)
  if (!s) {
    return (
      <Card title={`Kode ${kode} tidak ditemukan`}>
        <Link to="/saham/daftar" className="text-xs text-amber-400 hover:underline">← Daftar saham</Link>
      </Card>
    )
  }

  const qualityFields = ['laba_bersih', 'ebit', 'dna', 'cfo', 'capex', 'ekuitas', 'utang', 'kas', 'saham']
  const qualityRows = fund.data?.dataQuality ?? []
  const annualWindow = [...(fund.data?.tahunan ?? [])].sort((a, b) => a.tahun - b.tahun).slice(-4)
  const qualityByYear = new Map(qualityRows.map((q) => [q.tahun, q] as const))
  const annualQualityComplete = annualWindow.length === 4 && annualWindow.every((row) => {
    const q = qualityByYear.get(row.tahun)
    return !!q && !!q.periodeAkhir && !!q.mataUang && !!q.skala && q.skala > 0
      && q.basisLaporan !== 'TIDAK_DIKETAHUI'
      && ['AUDITED', 'UNAUDITED'].includes(q.statusAudit)
      && !!q.sumberRef
      && qualityFields.every((field) => !!q.lineItemMap[field] && q.validasi[field] === 'OK')
  })
  const dividendsInWindow = (fund.data?.dividen ?? []).filter((d) => annualWindow.some((y) => d.tanggal.slice(0, 4) === String(y.tahun)))
  const dividendQualityByDate = new Map((fund.data?.dividendQuality ?? []).map((q) => [q.tanggal, q] as const))
  const dividendsQualityComplete = dividendsInWindow.every((d) => {
    const q = dividendQualityByDate.get(d.tanggal)
    return !!q && q.adjustmentBasis !== 'UNKNOWN' && !!q.sumberRef && q.validasi.jumlah === 'OK'
  })
  const dataQualityComplete = !!fund.data
    && fund.data.dataQualityStatus === 'METADATA_AVAILABLE'
    && annualQualityComplete
    && dividendsQualityComplete
  const hasilGerbang = fund.data
    ? evaluasiGerbang({
        tahunan: fund.data.tahunan, dividen: fund.data.dividen, harga: s.close,
        sbnPct: Number(sbn) || 0, bank: isBank(s.industry), manual: fund.data.manual,
        dataQualityComplete
      })
    : null
  const dividenPerTahun = new Map<number, number>()
  for (const d of fund.data?.dividen ?? []) {
    const y = Number(d.tanggal.slice(0, 4))
    dividenPerTahun.set(y, (dividenPerTahun.get(y) ?? 0) + d.jumlah)
  }
  const dy = [...dividenPerTahun.entries()].sort((a, b) => b[0] - a[0])
  const inWatch = watch.includes(s.code)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to={`/saham/sektoral/${encodeURIComponent(s.sector)}`} className="text-xs text-amber-400 hover:underline">← {s.sector}</Link>
          <h1 className="mt-2 text-2xl font-bold text-white">{s.code} <span className="text-base font-normal text-slate-400">{s.name}</span></h1>
          <p className="text-sm text-slate-400">{s.industry} • Harga terakhir {rp(s.close)} {s.change !== 0 && <span className={s.change >= 0 ? 'text-emerald-400' : 'text-rose-400'}>({s.change >= 0 ? '+' : ''}{num(s.change, 0)})</span>}</p>
        </div>
        <button onClick={() => toggle(s.code)} className={`rounded-lg px-4 py-2 text-sm font-semibold ${inWatch ? 'bg-amber-500 text-slate-950' : 'border border-slate-700 text-slate-200'}`}>
          {inWatch ? '★ Di watchlist' : '☆ Tambah watchlist'}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="PER" value={num(s.per, 1) + 'x'} sub={s.per > 0 && s.per <= 100 ? '' : 'Di luar batas wajar'} />
        <Stat label="PBV" value={num(s.pbv, 2) + 'x'} />
        <Stat label="ROE" value={pct(s.roe, 1)} />
        <Stat label="DER" value={num(s.der / 100, 2) + "x"} sub="Utang / ekuitas" />
        <Stat label="Yield" value={pct(s.divYield)} sub={`DPS ${rp(s.dps)}`} tone="gold" />
        <Stat label="Bulan bayar" value={s.divMonths.length ? s.divMonths.join(', ') : '—'} sub="Dari data 12 bulan" />
        <Stat label="Nilai wajar (formula lama)" value={rp(s.fairValue)} sub="Graham + yield; lihat catatan" />
        <Stat label="MoS (formula lama)" value={pct(s.mosPct, 1)} sub="Belum divalidasi; jangan jadi dasar beli" />
      </div>

      <Card title="Gerbang SQP-ID V8.5" sub="Dihitung dari laporan tahunan Yahoo (sekunder, belum diverifikasi).">
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <label className="text-xs text-slate-400">Yield SBN 10 th (%)
            <input className="mt-1 w-32 rounded-lg border border-slate-700 bg-[#0b111e] px-3 py-2 text-sm" value={sbn} onChange={(e) => setSbn(e.target.value)} />
          </label>
          <Link to="/framework" className="text-xs text-amber-400 hover:underline">Buka framework lengkap →</Link>
        </div>
        {fund.loading && <Loading />}
        {fund.error && <ErrorBox msg={fund.error} />}
        {hasilGerbang && (
          <>
            {!dataQualityComplete && (
              <div className="mb-4 rounded-lg border border-amber-700/60 bg-amber-950/20 p-3 text-sm text-amber-200">
                <b>Penilaian fundamental ditahan.</b> Metadata laporan belum lengkap atau belum terverifikasi
                (periode, mata uang, skala, basis laporan, dan pemetaan baris sumber). Status LOLOS/GAGAL
                tidak akan diberikan sampai data memenuhi pemeriksaan kualitas.
              </div>
            )}
            <p className="mb-3 text-sm text-slate-300">
              Peran: <b className="text-amber-400">{hasilGerbang.ember === 'BELUM' ? 'belum bisa ditentukan' : hasilGerbang.ember}</b>
              {' • '}Jendela {hasilGerbang.jendela} tahun{hasilGerbang.jendelaPenuh ? '' : ' (di bawah jendela penuh: beli diblokir)'}
            </p>
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-400"><tr className="border-b border-slate-800"><th className="py-2">Gerbang</th><th>Nama</th><th>Status</th><th>Nilai</th><th>Catatan</th></tr></thead>
              <tbody>
                {hasilGerbang.gerbang.map((g) => (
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
            <FormManual kode={s.code} awal={fund.data?.manual ?? null} onSimpan={fund.reload} />
          </>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Laporan tahunan" sub="Nilai dalam rupiah. Kosong = tidak tersedia di sumber.">
          {!fund.data || fund.data.tahunan.length === 0 ? (
            <p className="text-sm text-slate-400">Belum ada data laporan untuk {s.code}.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="uppercase text-slate-400"><tr className="border-b border-slate-800"><th className="py-2">Tahun</th><th className="text-right">Pendapatan</th><th className="text-right">Laba induk</th><th className="text-right">CFO</th><th className="text-right">Utang</th><th className="text-right">Kas</th></tr></thead>
                <tbody>
                  {[...fund.data.tahunan].reverse().map((r) => (
                    <tr key={r.tahun} className="border-b border-slate-800/60">
                      <td className="py-2">{r.tahun}</td>
                      <td className="text-right">{juta(r.pendapatan)}</td>
                      <td className="text-right">{juta(r.laba_bersih)}</td>
                      <td className="text-right">{juta(r.cfo)}</td>
                      <td className="text-right">{juta(r.utang)}</td>
                      <td className="text-right">{juta(r.kas)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card title="Riwayat dividen" sub="Dijumlah per tahun ex-date (perkiraan tahun buku).">
          {dy.length === 0 ? (
            <p className="text-sm text-slate-400">Belum ada riwayat dividen.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-400"><tr className="border-b border-slate-800"><th className="py-2">Tahun</th><th className="text-right">DPS total</th></tr></thead>
              <tbody>
                {dy.map(([y, v]) => (
                  <tr key={y} className="border-b border-slate-800/60"><td className="py-2">{y}</td><td className="text-right">{rp(v)}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      <p className="text-[11px] text-slate-500">Edukasi, bukan saran investasi. Angka dari Yahoo Finance belum diverifikasi ke laporan resmi emiten.</p>
    </div>
  )
}
