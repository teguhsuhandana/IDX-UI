import { useState, type FormEvent } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Home, Briefcase, Compass, Calendar, Wallet, Calculator, TrendingUp, Search, BookOpen } from 'lucide-react'

type Icon = React.ComponentType<{ size?: number; className?: string }>
type Item = { to: string; label: string; icon?: Icon; end?: boolean }

const GROUPS: { title: string; items: Item[] }[] = [
  { title: 'Menu', items: [
    { to: '/', label: 'Beranda', icon: Home, end: true },
    { to: '/portofolio', label: 'Portofolio', icon: Briefcase },
    { to: '/my-wealth', label: 'My Wealth', icon: Wallet },
    { to: '/kalender-dividen', label: 'Kalender Dividen', icon: Calendar }
  ] },
  { title: 'Discovery', items: [
    { to: '/discovery/dividen', label: 'Dividen' },
    { to: '/discovery/financial', label: 'Financial' },
    { to: '/discovery/valuasi', label: 'Valuasi' },
    { to: '/discovery/watchlist', label: 'Watchlist' }
  ] },
  { title: 'Saham', items: [
    { to: '/saham/daftar', label: 'Daftar Saham' },
    { to: '/saham/sektoral', label: 'Riset Sektoral' },
    { to: '/saham/laporan-tahunan', label: 'Laporan Tahunan' },
    { to: '/saham/public-expose', label: 'Public Expose' }
  ] },
  { title: 'Framework', items: [
    { to: '/framework', label: 'SQP-ID V8.5', icon: BookOpen }
  ] },
  { title: 'Tools', items: [
    { to: '/tools/kalkulator-dividen', label: 'Kalkulator Dividen', icon: Calculator },
    { to: '/tools/perencanaan', label: 'Perencanaan Portofolio', icon: Compass }
  ] }
]

export default function Layout() {
  const navigate = useNavigate()
  const [q, setQ] = useState('')

  function onSearch(e: FormEvent) {
    e.preventDefault()
    if (!q.trim()) return
    navigate(`/saham/daftar?q=${encodeURIComponent(q.trim().toUpperCase())}`)
    setQ('')
  }

  return (
    <div className="flex min-h-screen">
      <aside className="flex w-14 shrink-0 flex-col border-r border-slate-800 bg-[#0b111e] md:w-60">
        <div className="flex h-16 items-center gap-3 border-b border-slate-800 px-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500 text-slate-950">
            <TrendingUp size={20} />
          </div>
          <span className="hidden font-bold tracking-tight md:block">Panen<span className="text-amber-400">Dividen</span></span>
        </div>
        <nav className="flex-1 space-y-4 overflow-y-auto p-2 pt-4">
          {GROUPS.map((g) => (
            <div key={g.title}>
              <p className="mb-1 hidden px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500 md:block">{g.title}</p>
              <div className="space-y-0.5">
                {g.items.map((it) => {
                  const Ic = it.icon
                  return (
                    <NavLink
                      key={it.to}
                      to={it.to}
                      end={it.end}
                      title={it.label}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
                          isActive ? 'bg-amber-500 font-semibold text-slate-950' : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'
                        } ${Ic ? '' : 'hidden md:flex'}`
                      }
                    >
                      {Ic ? <Ic size={18} /> : null}
                      <span className={Ic ? 'hidden md:inline' : ''}>{it.label}</span>
                    </NavLink>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className="hidden border-t border-slate-800 p-3 text-xs text-slate-500 md:block">Data: Turso • Edukasi, bukan saran investasi</div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-slate-800 bg-[#070b14] px-4 py-3 md:px-7">
          <form onSubmit={onSearch} className="relative w-full max-w-md">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari kode saham (contoh: BBRI, BMRI)"
              className="w-full rounded-xl border border-slate-700 bg-[#0b111e] py-2 pl-9 pr-3 text-sm text-slate-100 outline-none focus:border-amber-500"
            />
          </form>
        </header>
        <main className="min-w-0 flex-1 p-4 md:p-7">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
