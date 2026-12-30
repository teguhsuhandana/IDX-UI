import { useEffect, useState } from 'react'

const KEY = 'nd_watchlist'

export function useWatchlist() {
  const [watch, setWatch] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]') as string[] } catch { return [] }
  })
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(watch)) }, [watch])
  const toggle = (code: string) =>
    setWatch((w) => (w.includes(code) ? w.filter((c) => c !== code) : [...w, code]))
  return { watch, toggle }
}
