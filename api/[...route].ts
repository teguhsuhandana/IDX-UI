import { createClient } from '@libsql/client'
import { evaluasiGerbang, valuasiDdm, isBank, KE_DASAR_PERSEN, type Tahunan, type Dividen } from '../src/web/lib/gates'

const db = createClient({
  url: process.env.TURSO_DATABASE_URL || '',
  authToken: process.env.TURSO_AUTH_TOKEN
})

// Diatur di Vercel: Settings > Environment Variables > ADMIN_KEY
const ADMIN_KEY = process.env.ADMIN_KEY || ''

// Pastikan tabel yang dipakai menu PanenDividen ada (aman dijalankan berulang).
let tablesReady: Promise<void> | null = null
function ensureTables(): Promise<void> {
  if (!tablesReady) {
    tablesReady = (async () => {
      await db.execute(`CREATE TABLE IF NOT EXISTS portfolios (
        id TEXT PRIMARY KEY, portfolio_name TEXT, stock_code TEXT,
        lots REAL, avg_price REAL, buy_date TEXT)`)
      await db.execute(`CREATE TABLE IF NOT EXISTS wealth_items (
        id TEXT PRIMARY KEY, category TEXT, name TEXT, amount REAL, notes TEXT)`)
    })().catch((e) => { tablesReady = null; throw e })
  }
  return tablesReady
}

async function loadStocks(): Promise<any[]> {
  const master = await db.execute('SELECT * FROM stock_screener ORDER BY code ASC')
  const latest = await db.execute(`
    SELECT s.stock_code, s.price_close, s.change
    FROM stock_summary s
    JOIN (SELECT stock_code, MAX(date) AS d FROM stock_summary GROUP BY stock_code) m
      ON s.stock_code = m.stock_code AND s.date = m.d
  `)
  const priceMap = new Map<string, any>()
  for (const row of latest.rows) priceMap.set(String(row.stock_code), row)

  return master.rows.map((s: any) => {
    const p: any = priceMap.get(String(s.code)) || {}
    let months: number[] = []
    try { months = JSON.parse(String(s.div_months || '[]')) } catch { months = [] }
    const o = {
      code: String(s.code),
      name: String(s.name || s.code),
      sector: String(s.sector || 'Lainnya'),
      industry: String(s.industry || 'Umum'),
      close: Number(p.price_close || 0),
      change: Number(p.change || 0),
      per: Number(s.per || 0),
      pbv: Number(s.pbv || 0),
      roe: Number(s.roe || 0),
      der: Number(s.der || 0),
      dps: Number(s.dps || 0),
      divYield: Number(s.div_yield || 0),
      divMonths: months,
      fairValue: Number(s.fair_value || 0),
      entryPrice: Number(s.entry_price || 0),
      mosPct: Number(s.mos_pct || 0)
    }
    // Bendera kualitas data: nilai di luar batas wajar tidak ditampilkan (dianggap data rusak)
    const perOk = o.per > 0 && o.per <= 100
    const pbvOk = o.pbv > 0 && o.pbv <= 20
    const roeOk = o.roe > -100 && o.roe <= 100
    const yldOk = o.divYield >= 0 && o.divYield <= 30
    const fvOk = yldOk && o.close > 0 && o.fairValue > 0 && o.fairValue <= o.close * 5 && o.fairValue >= o.close * 0.2
    return {
      ...o,
      perOk, pbvOk, roeOk, yldOk, fvOk,
      fairValue: fvOk ? o.fairValue : 0,
      mosPct: fvOk ? o.mosPct : 0
    }
  })
}

async function loadRows(sql: string): Promise<any[]> {
  try { return (await db.execute(sql)).rows as any[] } catch { return [] }
}

function readBody(req: any): any {
  const b = req.body
  if (b === undefined || b === null || b === '') return {}
  if (typeof b === 'string') { try { return JSON.parse(b) } catch { return {} } }
  return b
}

const newId = (p: string) => `${p}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
const today = () => new Date().toISOString().slice(0, 10)

export default async function handler(req: any, res: any) {
  const url = new URL(req.url || '/', 'http://localhost')
  const path = url.pathname.replace(/\/+$/, '') || '/'
  const method = String(req.method || 'GET').toUpperCase()

  try {
    await ensureTables()
    if (path === '/api/health') return res.status(200).json({ ok: true })

    // ----- BACA (publik) -----
    if (method === 'GET') {
      if (path === '/api/candidates') {
        return res.status(200).json({ data: await loadStocks() })
      }
      if (path === '/api/screener') {
        const stocks = await loadStocks()
        const byCode = new Map(stocks.map((x: any) => [x.code, x]))
        const fRows = await loadRows('SELECT * FROM fund_tahunan ORDER BY kode ASC, tahun ASC')
        const dRows = await loadRows('SELECT kode, tanggal, jumlah FROM fund_dividen')
        const num = (v: any) => (v === null || v === undefined ? null : Number(v))
        const tahunanMap = new Map<string, Tahunan[]>()
        for (const r of fRows) {
          const k = String(r.kode)
          const arr = tahunanMap.get(k) ?? []
          arr.push({
            tahun: Number(r.tahun), pendapatan: num(r.pendapatan), laba_bersih: num(r.laba_bersih),
            ebit: num(r.ebit), dna: num(r.dna), ebitda: num(r.ebitda), cfo: num(r.cfo), capex: num(r.capex),
            ekuitas: num(r.ekuitas), utang: num(r.utang), kas: num(r.kas), saham: num(r.saham)
          })
          tahunanMap.set(k, arr)
        }
        const dividenMap = new Map<string, Dividen[]>()
        for (const r of dRows) {
          const k = String(r.kode)
          const arr = dividenMap.get(k) ?? []
          arr.push({ tanggal: String(r.tanggal), jumlah: Number(r.jumlah) })
          dividenMap.set(k, arr)
        }
        const SBN_DASAR = 7.785
        const hasil: any[] = []
        for (const [kode, tahunan] of tahunanMap) {
          const st: any = byCode.get(kode)
          if (!st) continue
          const dividen = dividenMap.get(kode) ?? []
          const harga = st.close > 0 ? st.close : null
          const bank = isBank(st.industry)
          const g = evaluasiGerbang({ tahunan, dividen, harga, sbnPct: SBN_DASAR, bank })
          const d = valuasiDdm({ tahunan, dividen, harga, kePersen: KE_DASAR_PERSEN })
          const gagal = g.gerbang.filter((x) => x.status === 'GAGAL').map((x) => x.id)
          const belum = g.gerbang.filter((x) => x.status === 'BELUM BISA DIUJI').map((x) => x.id)
          const belumOtomatis = belum.filter((id) => id !== 'G7' && id !== 'Q1')
          const lolosOtomatis = g.jendelaPenuh && gagal.length === 0 && belumOtomatis.length === 0 && g.ember !== 'BELUM'
          hasil.push({
            kode, nama: st.name, sektor: st.sector, industri: st.industry, harga, bank,
            jendela: g.jendela, jendelaPenuh: g.jendelaPenuh, ember: g.ember,
            gerbang: g.gerbang, gagal, belum, lolosOtomatis, ddm: d
          })
        }
        const distribusi: Record<string, { LOLOS: number; GAGAL: number; BELUM: number }> = {}
        for (const h of hasil) {
          for (const x of h.gerbang) {
            const k = (distribusi[x.id] ??= { LOLOS: 0, GAGAL: 0, BELUM: 0 })
            if (x.status === 'LOLOS') k.LOLOS++
            else if (x.status === 'GAGAL') k.GAGAL++
            else k.BELUM++
          }
        }
        res.setHeader?.('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400')
        return res.status(200).json({
          sumber: 'yfinance (sekunder, UNVERIFIED). Gerbang G7 dan Q1 selalu butuh input manual.',
          ringkasan: {
            diuji: hasil.length,
            jendelaPenuh: hasil.filter((h) => h.jendelaPenuh).length,
            lolosOtomatis: hasil.filter((h) => h.lolosOtomatis).length,
            gagalSatu: hasil.filter((h) => h.gagal.length === 1).length
          },
          distribusi,
          hasil
        })
      }
      if (path === '/api/fundamental') {
        const code = (url.searchParams.get('code') || '').trim().toUpperCase()
        if (!/^[A-Z]{3,5}$/.test(code)) return res.status(400).json({ error: 'Kode tidak valid' })
        let tahunan: any[] = []
        let dividen: any[] = []
        try {
          tahunan = (await db.execute({ sql: 'SELECT * FROM fund_tahunan WHERE kode = ? ORDER BY tahun ASC', args: [code] })).rows as any[]
        } catch { tahunan = [] }
        try {
          dividen = (await db.execute({ sql: 'SELECT tanggal, jumlah FROM fund_dividen WHERE kode = ? ORDER BY tanggal ASC', args: [code] })).rows as any[]
        } catch { dividen = [] }
        const num = (v: any) => (v === null || v === undefined ? null : Number(v))
        res.setHeader?.('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400')
        return res.status(200).json({
          sumber: 'yfinance (sekunder, UNVERIFIED)',
          tahunan: tahunan.map((r: any) => ({
            tahun: Number(r.tahun), pendapatan: num(r.pendapatan), laba_bersih: num(r.laba_bersih),
            ebit: num(r.ebit), dna: num(r.dna), ebitda: num(r.ebitda), cfo: num(r.cfo), capex: num(r.capex),
            ekuitas: num(r.ekuitas), utang: num(r.utang), kas: num(r.kas), saham: num(r.saham)
          })),
          dividen: dividen.map((r: any) => ({ tanggal: String(r.tanggal), jumlah: Number(r.jumlah) }))
        })
      }

      if (path === '/api/dashboard') {
        const stocks = await loadStocks()
        const stockByCode = new Map(stocks.map((s) => [s.code, s]))
        const pfRows = await loadRows('SELECT * FROM portfolios ORDER BY buy_date ASC')
        const wealthRows = await loadRows('SELECT * FROM wealth_items')
        const holdings = pfRows.map((p: any) => {
          const code = String(p.stock_code)
          const st: any = stockByCode.get(code) || { name: code, sector: 'Lainnya', close: 0, dps: 0, divMonths: [] }
          const lots = Number(p.lots)
          const avgPrice = Number(p.avg_price)
          const shares = lots * 100
          const close = st.close || avgPrice
          const costBasis = shares * avgPrice
          const marketValue = shares * close
          const estDivYear = shares * st.dps
          const pnl = marketValue - costBasis
          return {
            id: String(p.id),
            portfolioName: String(p.portfolio_name || 'PENSIUN'),
            code,
            name: st.name,
            sector: st.sector,
            lots,
            avgPrice,
            close,
            costBasis,
            marketValue,
            estDivYear,
            yoc: costBasis > 0 ? (estDivYear / costBasis) * 100 : 0,
            pnl,
            pnlPct: costBasis > 0 ? (pnl / costBasis) * 100 : 0,
            divMonths: st.divMonths,
            buyDate: String(p.buy_date || '')
          }
        })
        const wealth = wealthRows.map((w: any) => ({
          id: String(w.id),
          category: String(w.category),
          name: String(w.name),
          amount: Number(w.amount),
          notes: String(w.notes || '')
        }))
        res.setHeader?.('Cache-Control', 's-maxage=60, stale-while-revalidate=300')
        return res.status(200).json({ stocks, holdings, wealth })
      }
      return res.status(404).json({ error: 'Endpoint tidak ditemukan' })
    }

    // ----- TULIS (wajib kunci admin) -----
    if (!ADMIN_KEY || req.headers?.['x-admin-key'] !== ADMIN_KEY) {
      return res.status(401).json({ error: 'Kunci admin salah atau belum diatur di server' })
    }
    const body = readBody(req)

    if (path === '/api/portfolio' && method === 'POST') {
      const code = String(body.stock_code || '').trim().toUpperCase()
      const lots = Number(body.lots)
      const avg = Number(body.avg_price)
      const buyDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.buy_date || '')) ? String(body.buy_date) : today()
      if (!/^[A-Z]{3,5}$/.test(code)) return res.status(400).json({ error: 'Kode saham tidak valid' })
      if (!Number.isInteger(lots) || lots <= 0) return res.status(400).json({ error: 'Jumlah lot harus bilangan bulat di atas 0' })
      if (!Number.isFinite(avg) || avg <= 0) return res.status(400).json({ error: 'Harga beli tidak valid' })
      const id = newId('pf')
      await db.execute({
        sql: 'INSERT INTO portfolios (id, portfolio_name, stock_code, lots, avg_price, buy_date) VALUES (?, ?, ?, ?, ?, ?)',
        args: [id, String(body.portfolio_name || 'PENSIUN').slice(0, 40), code, lots, avg, buyDate]
      })
      return res.status(200).json({ ok: true, id })
    }

    if (path === '/api/portfolio' && method === 'DELETE') {
      const id = url.searchParams.get('id') || ''
      if (!id || id.length > 100) return res.status(400).json({ error: 'ID tidak valid' })
      await db.execute({ sql: 'DELETE FROM portfolios WHERE id = ?', args: [id] })
      return res.status(200).json({ ok: true })
    }

    if (path === '/api/wealth' && method === 'POST') {
      const name = String(body.name || '').trim().slice(0, 80)
      const amount = Number(body.amount)
      if (!name) return res.status(400).json({ error: 'Nama aset wajib diisi' })
      if (!Number.isFinite(amount) || amount < 0) return res.status(400).json({ error: 'Nilai aset tidak valid' })
      const id = newId('wl')
      await db.execute({
        sql: 'INSERT INTO wealth_items (id, category, name, amount, notes) VALUES (?, ?, ?, ?, ?)',
        args: [id, String(body.category || 'Lainnya').slice(0, 40), name, amount, String(body.notes || '').slice(0, 200)]
      })
      return res.status(200).json({ ok: true, id })
    }

    if (path === '/api/wealth' && method === 'DELETE') {
      const id = url.searchParams.get('id') || ''
      if (!id || id.length > 100) return res.status(400).json({ error: 'ID tidak valid' })
      await db.execute({ sql: 'DELETE FROM wealth_items WHERE id = ?', args: [id] })
      return res.status(200).json({ ok: true })
    }

    return res.status(404).json({ error: 'Endpoint tidak ditemukan' })
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Terjadi kesalahan di server' })
  }
}
