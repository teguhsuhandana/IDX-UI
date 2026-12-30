export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

export const rp = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`

export function rpShort(n: number): string {
  const a = Math.abs(n)
  const s = a >= 1e9 ? `${(a / 1e9).toFixed(2)} M` : a >= 1e6 ? `${(a / 1e6).toFixed(2)} Jt` : Math.round(a).toLocaleString('id-ID')
  return `${n < 0 ? '-' : ''}Rp ${s}`
}

export const pct = (n: number, d = 2) => `${n.toFixed(d)}%`
export const num = (n: number, d = 2) => n.toLocaleString('id-ID', { maximumFractionDigits: d, minimumFractionDigits: 0 })
export const todayIso = () => new Date().toISOString().slice(0, 10)
