import React, { useEffect, useState } from 'react'
import Sidebar, { MenuId } from './components/Sidebar'
import DashboardView, { Holding } from './components/DashboardView'
import { PortfolioPage, DiscoverPage } from './components/PortfolioAndDiscover'
import { ExtraPages } from './components/ExtraPages'

const DEFAULT_HOLDINGS: Holding[] = [
  { code: 'BMRI', name: 'Bank Mandiri Tbk.', sector: 'Financials', lots: 80, avgPrice: 5200, currentPrice: 5375, dps: 350, payMonth: 'Mei' },
  { code: 'BBRI', name: 'Bank Rakyat Indonesia Tbk.', sector: 'Financials', lots: 100, avgPrice: 3150, currentPrice: 3040, dps: 310, payMonth: 'Apr' },
  { code: 'ADRO', name: 'Alamtri Resources Tbk.', sector: 'Energy', lots: 120, avgPrice: 2100, currentPrice: 2250, dps: 220, payMonth: 'Mei' },
  { code: 'AKRA', name: 'AKR Corporindo Tbk.', sector: 'Energy', lots: 150, avgPrice: 1280, currentPrice: 1320, dps: 100, payMonth: 'Mei' },
  { code: 'TSPC', name: 'Tempo Scan Pacific Tbk.', sector: 'Healthcare', lots: 100, avgPrice: 2450, currentPrice: 2510, dps: 125, payMonth: 'Jun' }
]

export default function App() {
  const [menu, setMenu] = useState<MenuId>('dashboard')
  const [stocks, setStocks] = useState<any[]>([])
  const [holdings, setHoldings] = useState<Holding[]>(() => {
    const saved = localStorage.getItem('panen_dividen_holdings')
    return saved ? JSON.parse(saved) : DEFAULT_HOLDINGS
  })

  useEffect(() => {
    localStorage.setItem('panen_dividen_holdings', JSON.stringify(holdings))
  }, [holdings])

  useEffect(() => {
    fetch('/api/candidates?limit=150')
      .then((r) => r.json())
      .then((res) => {
        const list = res.data || []
        setStocks(list)
        if (list.length > 0) {
          setHoldings((prev) =>
            prev.map((h) => {
              const found = list.find((s: any) => s.code === h.code)
              return found && found.close > 0 ? { ...h, currentPrice: found.close, sector: found.sector || h.sector } : h
            })
          )
        }
      })
      .catch(() => {})
  }, [])

  const addHolding = (h: Holding) => {
    setHoldings((prev) => [...prev.filter((item) => item.code !== h.code), h])
  }

  const removeHolding = (code: string) => {
    setHoldings((prev) => prev.filter((item) => item.code !== code))
  }

  const titles: Record<MenuId, string> = {
    dashboard: 'Perjalanan Investasimu & Passive Income',
    portfolio: 'Kelola Portofolio & Lot Saham',
    discover: 'Discover Saham per Sektor & Valuasi MoS',
    calendar: 'Kalender Dividen 2026',
    wealth: 'My Wealth (Kekayaan Bersih)',
    drip: 'Simulasi DRIP (Compounding Dividen)'
  }

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 flex font-sans">
      <Sidebar active={menu} onSelect={setMenu} />
      <main className="flex-1 p-4 md:p-7 overflow-y-auto max-w-7xl mx-auto w-full">
        <header className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-800/80 pb-4">
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-white">{titles[menu]}</h1>
            <p className="text-xs text-slate-400 mt-0.5">Terhubung ke Turso Cloud • {stocks.length} Emiten IDX Terpantau</p>
          </div>
        </header>

        {menu === 'dashboard' && <DashboardView holdings={holdings} onGoPortfolio={() => setMenu('portfolio')} />}
        {menu === 'portfolio' && <PortfolioPage holdings={holdings} onAdd={addHolding} onRemove={removeHolding} />}
        {menu === 'discover' && <DiscoverPage stocks={stocks} />}
        {(menu === 'calendar' || menu === 'wealth' || menu === 'drip') && (
          <ExtraPages mode={menu} holdings={holdings} />
        )}
      </main>
    </div>
  )
}
