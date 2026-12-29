import { createClient } from '@libsql/client'

const db = createClient({
  url: process.env.TURSO_DATABASE_URL!,
  authToken: process.env.TURSO_AUTH_TOKEN
})

function calcScores(row: any) {
  const per = Number(row.per) || 0
  const pbv = Number(row.pbv) || 0
  const roe = Number(row.roe) || 0
  const npm = Number(row.npm) || 0
  const der = Number(row.der) || 0
  const mom26 = Number(row.week26_pc) || 0

  const valScore = per > 0 ? Math.max(0, Math.min(100, 100 - per * 2.5 - pbv * 5)) : 30
  const qualScore = Math.max(0, Math.min(100, roe * 2.5 + npm * 1.5 - der * 10))
  const momScore = Math.max(0, Math.min(100, 50 + mom26))
  return {
    valueScore: Number(valScore.toFixed(1)),
    qualityScore: Number(qualScore.toFixed(1)),
    momentumScore: Number(momScore.toFixed(1)),
    compositeScore: Number(((valScore + qualScore + momScore) / 3).toFixed(1))
  }
}

export default async function handler(req: any, res: any) {
  const url = new URL(req.url, `http://${req.headers.host}`)
  const path = url.pathname
  const q = url.searchParams

  try {
    if (path === '/api/health') {
      return res.status(200).json({ ok: true, service: 'idx-ui-vercel', ts: new Date().toISOString() })
    }

    if (path === '/api/general') {
      const rs = await db.execute('SELECT code, name, industry, sector, sub_sector, sub_industry FROM stock_screener')
      const rows = rs.rows
      return res.status(200).json({
        stockList: rows.map((r: any) => ({ code: r.code, name: r.name })),
        industries: [...new Set(rows.map((r: any) => r.industry).filter(Boolean))],
        sectors: [...new Set(rows.map((r: any) => r.sector).filter(Boolean))],
        subSectors: [...new Set(rows.map((r: any) => r.sub_sector).filter(Boolean))],
        subIndustries: [...new Set(rows.map((r: any) => r.sub_industry).filter(Boolean))]
      })
    }

    if (path === '/api/candidates' || path === '/api/screener/ranked') {
      const rs = await db.execute('SELECT * FROM stock_screener')
      const sumRs = await db.execute('SELECT * FROM stock_summary ORDER BY date DESC')
      const latestMap = new Map()
      for (const s of sumRs.rows) {
        if (!latestMap.has(s.stock_code)) latestMap.set(s.stock_code, s)
      }

      const search = (q.get('search') || '').toLowerCase()
      const sector = q.get('sector') || ''
      const limit = Number(q.get('limit') || 50)
      const offset = Number(q.get('offset') || 0)

      let items = rs.rows.map((r: any) => {
        const s = latestMap.get(r.code) || {}
        const scores = calcScores(r)
        return {
          code: r.code,
          name: r.name,
          sector: r.sector,
          industry: r.industry,
          marketCapital: r.market_capital,
          per: r.per,
          pbv: r.pbv,
          roe: r.roe,
          roa: r.roa,
          npm: r.npm,
          der: r.der,
          week4PC: r.week4_pc,
          week13PC: r.week13_pc,
          week26PC: r.week26_pc,
          week52PC: r.week52_pc,
          close: s.price_close || 0,
          change: s.change || 0,
          volume: s.volume || 0,
          value: s.value || 0,
          ...scores
        }
      })

      if (search) {
        items = items.filter(
          (i: any) =>
            String(i.code).toLowerCase().includes(search) ||
            String(i.name).toLowerCase().includes(search) ||
            String(i.sector).toLowerCase().includes(search)
        )
      }
      if (sector) {
        items = items.filter((i: any) => i.sector === sector)
      }

      items.sort((a: any, b: any) => b.compositeScore - a.compositeScore)
      if (path === '/api/screener/ranked') {
        return res.status(200).json(items.slice(offset, offset + limit))
      }
      return res.status(200).json({
        date: new Date().toISOString().slice(0, 10).replace(/-/g, ''),
        totalCount: items.length,
        limit,
        offset,
        serverTimestamp: Date.now(),
        data: items.slice(offset, offset + limit)
      })
    }

    if (path === '/api/sector/strength') {
      const week = q.get('week') === '52' ? 'week52_pc' : 'week26_pc'
      const rs = await db.execute(`SELECT sector, AVG(${week}) as avgMomentum, COUNT(*) as count FROM stock_screener WHERE sector IS NOT NULL GROUP BY sector ORDER BY avgMomentum DESC`)
      const data = rs.rows.map((r: any, idx: number) => ({
        sector: r.sector,
        avgMomentum: Number(Number(r.avgMomentum || 0).toFixed(2)),
        count: Number(r.count || 0),
        rank: idx + 1
      }))
      return res.status(200).json(data)
    }

    if (path === '/api/screener/bid-offer') {
      const rs = await db.execute(`
        SELECT s.sector, SUM(COALESCE(m.bid_volume, 0)) as bidVolume, SUM(COALESCE(m.offer_volume, 0)) as offerVolume, COUNT(*) as count
        FROM stock_screener s LEFT JOIN stock_summary m ON s.code = m.stock_code
        WHERE s.sector IS NOT NULL GROUP BY s.sector
      `)
      return res.status(200).json({
        date: new Date().toISOString().slice(0, 10).replace(/-/g, ''),
        data: rs.rows
      })
    }

    if (path === '/api/screener/rsi') {
      const rs = await db.execute('SELECT code, sector FROM stock_screener')
      const byCode = rs.rows.map((r: any) => ({ code: r.code, sector: r.sector, rsi: 50 }))
      return res.status(200).json({
        date: new Date().toISOString().slice(0, 10).replace(/-/g, ''),
        period: 14,
        data: { byCode, bySector: {} }
      })
    }

    const stockDetailMatch = path.match(/^\/api\/stock\/([^/]+)\/detail$/)
    if (stockDetailMatch) {
      const code = stockDetailMatch[1]!.toUpperCase()
      const rs = await db.execute({ sql: 'SELECT * FROM stock_screener WHERE code = ?', args: [code] })
      if (!rs.rows.length) return res.status(404).json({ error: 'Not found' })
      const r: any = rs.rows[0]
      const ohlcRs = await db.execute({ sql: 'SELECT * FROM stock_summary WHERE stock_code = ? ORDER BY date ASC', args: [code] })
      const ohlc = ohlcRs.rows.map((o: any) => ({
        date: new Date(Number(o.date)).toISOString().slice(0, 10).replace(/-/g, ''),
        open: o.price_open,
        high: o.price_high,
        low: o.price_low,
        close: o.price_close,
        volume: o.volume,
        change: o.change
      }))
      const latest: any = ohlc[ohlc.length - 1] || {}
      return res.status(200).json({
        code: r.code,
        name: r.name,
        sector: r.sector,
        industry: r.industry,
        fundamental: { per: r.per, pbv: r.pbv, roe: r.roe, roa: r.roa, npm: r.npm, der: r.der },
        ...calcScores(r),
        value: latest.close ? latest.close * (latest.volume || 0) : 0,
        volume: latest.volume || 0,
        ohlc,
        flags: { hasNotation: Boolean(r.notation), hasCorpAction: Boolean(r.corp_action), hasUma: Boolean(r.uma_date) }
      })
    }

    return res.status(200).json([])
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }
}
