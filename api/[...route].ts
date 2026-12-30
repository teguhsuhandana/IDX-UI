import { createClient } from '@libsql/client'

const db = createClient({
  url: process.env.TURSO_DATABASE_URL!,
  authToken: process.env.TURSO_AUTH_TOKEN
})

export default async function handler(req: any, res: any) {
  const url = new URL(req.url, `http://${req.headers.host}`)
  const path = url.pathname

  try {
    // 1. Ambil semua data master saham + harga terbaru
    const stocksRs = await db.execute('SELECT * FROM stock_screener ORDER BY code ASC')
    const sumRs = await db.execute('SELECT * FROM stock_summary ORDER BY date DESC')
    const priceMap = new Map<string, any>()
    for (const row of sumRs.rows) {
      if (!priceMap.has(String(row.stock_code))) priceMap.set(String(row.stock_code), row)
    }

    const stocks = stocksRs.rows.map((s: any) => {
      const p = priceMap.get(String(s.code)) || {}
      let months: number[] = []
      try { months = JSON.parse(String(s.div_months || '[]')) } catch {}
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

    // Kontrak yang dipakai App.tsx: /api/candidates -> { data: [...] }
    if (path === '/api/candidates' && req.method === 'GET') {
      return res.status(200).json({ data: stocks })
    }

    // 2. Endpoint Tambah / Hapus Portofolio
    if (path === '/api/portfolio' && req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
      const id = `pf_${Date.now()}`
      await db.execute({
        sql: 'INSERT INTO portfolios (id, portfolio_name, stock_code, lots, avg_price, buy_date) VALUES (?, ?, ?, ?, ?, ?)',
        args: [id, body.portfolio_name || 'PENSIUN', String(body.stock_code).toUpperCase(), Number(body.lots), Number(body.avg_price), body.buy_date || new Date().toISOString().slice(0, 10)]
      })
      return res.status(200).json({ ok: true, id })
    }

    if (path === '/api/portfolio' && req.method === 'DELETE') {
      const id = url.searchParams.get('id')
      if (id) await db.execute({ sql: 'DELETE FROM portfolios WHERE id = ?', args: [id] })
      return res.status(200).json({ ok: true })
    }

    // 3. Endpoint Tambah / Hapus Kekayaan (My Wealth)
    if (path === '/api/wealth' && req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
      const id = `wl_${Date.now()}`
      await db.execute({
        sql: 'INSERT INTO wealth_items (id, category, name, amount, notes) VALUES (?, ?, ?, ?, ?)',
        args: [id, body.category || 'Kas / RDN', body.name, Number(body.amount), body.notes || '']
      })
      return res.status(200).json({ ok: true, id })
    }

    if (path === '/api/wealth' && req.method === 'DELETE') {
      const id = url.searchParams.get('id')
      if (id) await db.execute({ sql: 'DELETE FROM wealth_items WHERE id = ?', args: [id] })
      return res.status(200).json({ ok: true })
    }

    // 4. Data Utama Dashboard Lengkap
    let pfRows: any[] = []
    let wealthRows: any[] = []
    try { pfRows = (await db.execute('SELECT * FROM portfolios')).rows } catch {}
    try { wealthRows = (await db.execute('SELECT * FROM wealth_items')).rows } catch {}

    const stockByCode = new Map(stocks.map(s => [s.code, s]))
    const holdings = pfRows.map((p: any) => {
      const code = String(p.stock_code)
      const st = stockByCode.get(code) || { name: code, sector: 'Lainnya', close: Number(p.avg_price), dps: 0, divYield: 0, divMonths: [], fairValue: 0, mosPct: 0 }
      const shares = Number(p.lots) * 100
      const costBasis = shares * Number(p.avg_price)
      const marketValue = shares * (st.close || Number(p.avg_price))
      const estDivYear = shares * st.dps
      const yoc = costBasis > 0 ? (estDivYear / costBasis) * 100 : 0
      const pnl = marketValue - costBasis
      const pnlPct = costBasis > 0 ? (pnl / costBasis) * 100 : 0
      return {
        id: String(p.id),
        portfolioName: String(p.portfolio_name || 'PENSIUN'),
        code,
        name: st.name,
        sector: st.sector,
        lots: Number(p.lots),
        avgPrice: Number(p.avg_price),
        close: st.close,
        costBasis,
        marketValue,
        estDivYear,
        yoc,
        pnl,
        pnlPct,
        divMonths: st.divMonths.length ? st.divMonths : [],
        buyDate: String(p.buy_date || '')
      }
    })

    return res.status(200).json({
      stocks,
      holdings,
      wealth: wealthRows.map((w: any) => ({
        id: String(w.id),
        category: String(w.category),
        name: String(w.name),
        amount: Number(w.amount),
        notes: String(w.notes || '')
      }))
    })
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
}
