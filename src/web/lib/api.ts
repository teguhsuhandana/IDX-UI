export type Stock = {
  code: string; name: string; sector: string; industry: string
  close: number; change: number; per: number; pbv: number; roe: number; der: number
  dps: number; divYield: number; divMonths: number[]
  fairValue: number; entryPrice: number; mosPct: number
  perOk: boolean; pbvOk: boolean; roeOk: boolean; yldOk: boolean; fvOk: boolean
}
export type Holding = {
  id: string; portfolioName: string; code: string; name: string; sector: string
  lots: number; avgPrice: number; close: number; costBasis: number; marketValue: number
  estDivYear: number; yoc: number; pnl: number; pnlPct: number; divMonths: number[]; buyDate: string
  dividenDiterima: number
}
export type WealthItem = { id: string; category: string; name: string; amount: number; notes: string }
export type RiwayatDividen = { tanggal: string; kode: string; nilai: number }
export type Dashboard = { stocks: Stock[]; holdings: Holding[]; wealth: WealthItem[]; riwayatDividen: RiwayatDividen[] }

const KEY = 'nd_admin_key'

async function parse<T>(r: Response): Promise<T> {
  const body = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((body as { error?: string }).error || `Error ${r.status}`)
  return body as T
}

export async function getDashboard(): Promise<Dashboard> {
  return parse<Dashboard>(await fetch('/api/dashboard'))
}

// Tulis data (tambah/hapus) butuh kunci admin. Kunci disimpan di browser ini saja.
export async function adminWrite<T = unknown>(method: 'POST' | 'DELETE', url: string, body?: unknown): Promise<T> {
  let key = localStorage.getItem(KEY) || ''
  if (!key) {
    key = window.prompt('Masukkan kunci admin:') || ''
    if (!key) throw new Error('Dibatalkan')
    localStorage.setItem(KEY, key)
  }
  const r = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', 'x-admin-key': key },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  if (r.status === 401) localStorage.removeItem(KEY)
  return parse<T>(r)
}

// Membaca histori analisis privat memakai kunci admin yang sama dengan operasi tulis.
export async function adminRead<T = unknown>(url: string): Promise<T> {
  let key = localStorage.getItem(KEY) || ''
  if (!key) {
    key = window.prompt('Masukkan kunci admin:') || ''
    if (!key) throw new Error('Dibatalkan')
    localStorage.setItem(KEY, key)
  }
  const r = await fetch(url, { headers: { 'x-admin-key': key } })
  if (r.status === 401) localStorage.removeItem(KEY)
  return parse<T>(r)
}
