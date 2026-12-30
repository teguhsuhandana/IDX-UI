import { createClient } from '@libsql/client'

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
    return {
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
