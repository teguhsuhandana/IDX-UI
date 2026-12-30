import { useState } from 'react'
import { useDashboard } from '../lib/useDashboard'
import { useWatchlist } from '../lib/useWatchlist'
import { Card, Loading, ErrorBox, inputCls } from '../components/ui'
import StockTable from '../components/StockTable'
import type { Stock } from '../lib/api'

type Kind = 'dividen' | 'financial' | 'valuasi' | 'watchlist'

const TITLES: Record<Kind, [string, string]> = {
  dividen: ['Discovery: Dividen', 'Diurutkan dari yield dividen tertinggi (dividen 12 bulan terakhir).'],
  financial: ['Discovery: Financial', 'Diurutkan dari ROE tertinggi. Cek juga DER (utang) sebelum memutuskan.'],
  valuasi: ['Discovery: Valuasi', 'Diurutkan dari margin of safety (MoS) tertinggi terhadap nilai wajar.'],
  watchlist: ['Watchlist', 'Saham yang Anda beri bintang. Disimpan di browser ini.']
}

export default function Discovery({ kind }: { kind: Kind }) {
  const { data, loading, error } = useDashboard()
  const { watch, toggle } = useWatchlist()
  const [q, setQ] = useState('')

  if (loading) return <Loading />
  if (error || !data) return <ErrorBox msg={error} />

  const term = q.trim().toLowerCase()
  let rows: Stock[] = data.stocks.filter(
    (s) => s.close > 0 && `${s.code} ${s.name}`.toLowerCase().includes(term)
  )
  if (kind === 'dividen') rows = rows.filter((s) => s.divYield > 0).sort((a, b) => b.divYield - a.divYield)
  if (kind === 'financial') rows = rows.filter((s) => s.roe > 0).sort((a, b) => b.roe - a.roe)
  if (kind === 'valuasi') rows = rows.filter((s) => s.fairValue > 0).sort((a, b) => b.mosPct - a.mosPct)
  if (kind === 'watchlist') rows = rows.filter((s) => watch.includes(s.code))

  const [title, sub] = TITLES[kind]
  return (
    <Card
      title={title}
      sub={sub}
      action={<input className={`${inputCls} max-w-[220px]`} placeholder="Cari kode/nama" value={q} onChange={(e) => setQ(e.target.value)} />}
    >
      <StockTable rows={rows.slice(0, 200)} watch={watch} onToggle={toggle} />
    </Card>
  )
}
