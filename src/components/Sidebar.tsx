import React from 'react'
import {
  Home, Briefcase, Compass, Calendar, Wallet, Calculator, TrendingUp
} from 'lucide-react'

export type MenuId = 'dashboard' | 'portfolio' | 'discover' | 'calendar' | 'wealth' | 'drip'

interface SidebarProps {
  active: MenuId
  onSelect: (id: MenuId) => void
}

const MENUS: { id: MenuId; label: string; icon: React.ReactNode }[] = [
  { id: 'dashboard', label: 'Beranda', icon: <Home size={20} /> },
  { id: 'portfolio', label: 'Portofolio', icon: <Briefcase size={20} /> },
  { id: 'discover', label: 'Discover Sektor', icon: <Compass size={20} /> },
  { id: 'calendar', label: 'Kalender Dividen', icon: <Calendar size={20} /> },
  { id: 'wealth', label: 'My Wealth', icon: <Wallet size={20} /> },
  { id: 'drip', label: 'Simulasi DRIP', icon: <Calculator size={20} /> }
]

export default function Sidebar({ active, onSelect }: SidebarProps) {
  return (
    <aside className="w-16 md:w-56 bg-[#0b111e] border-r border-slate-800 flex flex-col justify-between min-h-screen shrink-0">
      <div>
        <div className="h-16 flex items-center gap-3 px-4 border-b border-slate-800">
          <div className="w-9 h-9 rounded-lg bg-amber-500 flex items-center justify-center text-slate-950 font-bold">
            <TrendingUp size={20} />
          </div>
          <span className="hidden md:block font-bold text-slate-100 tracking-tight">
            Panen<span className="text-amber-400">Dividen</span>
          </span>
        </div>

        <nav className="p-2 space-y-1 mt-2">
          {MENUS.map((m) => {
            const isActive = active === m.id
            return (
              <button
                key={m.id}
                onClick={() => onSelect(m.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                  isActive
                    ? 'bg-amber-500 text-slate-950 font-semibold shadow-lg shadow-amber-500/20'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'
                }`}
              >
                {m.icon}
                <span className="hidden md:inline">{m.label}</span>
              </button>
            )
          })}
        </nav>
      </div>

      <div className="p-3 border-t border-slate-800 hidden md:block text-xs text-slate-500">
        Turso Cloud • Unlimited Saham
      </div>
    </aside>
  )
}
