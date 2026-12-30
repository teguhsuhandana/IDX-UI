import type { ReactNode } from 'react'

export function Card({ title, sub, action, children, className = '' }: {
  title?: ReactNode; sub?: ReactNode; action?: ReactNode; children: ReactNode; className?: string
}) {
  return (
    <section className={`rounded-2xl border border-slate-800 bg-[#0f1729] p-5 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-sm font-semibold text-slate-100">{title}</h2>}
            {sub && <p className="mt-0.5 text-xs text-slate-400">{sub}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

type Tone = 'default' | 'pos' | 'neg' | 'gold'
const TONE: Record<Tone, string> = {
  default: 'text-white', pos: 'text-emerald-400', neg: 'text-rose-400', gold: 'text-amber-400'
}

export function Stat({ label, value, sub, tone = 'default' }: {
  label: string; value: string; sub?: string; tone?: Tone
}) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-[#0f1729] p-5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className={`mt-2 text-2xl font-bold ${TONE[tone]}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-400">{sub}</p>}
    </div>
  )
}

export function Loading() {
  return <p className="text-sm text-slate-400">Memuat data…</p>
}

export function ErrorBox({ msg }: { msg?: string | null }) {
  return (
    <div className="rounded-xl border border-rose-900 bg-rose-950/40 p-4 text-sm text-rose-300">
      Gagal memuat data: {msg || 'tidak diketahui'}
    </div>
  )
}

export function ComingSoon({ title, desc }: { title: string; desc: string }) {
  return (
    <Card title={title}>
      <p className="text-sm text-slate-400">{desc}</p>
      <p className="mt-3 inline-block rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-400">Segera hadir</p>
    </Card>
  )
}

export const inputCls = 'w-full rounded-lg border border-slate-700 bg-[#0b111e] px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-500'
export const btnPrimary = 'rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50'
export const btnGhost = 'rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800'

export function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block text-xs text-slate-400">
      {label}
      <input className={`${inputCls} mt-1`} type="number" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}
