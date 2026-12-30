import { useEffect, useState } from 'react'
import type { Tahunan, Dividen, Manual } from './gates'

export function useFundamental(kode: string) {
  const [tick, setTick] = useState(0)
  const [data, setData] = useState<{ tahunan: Tahunan[]; dividen: Dividen[]; manual: Manual | null } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (!kode) return
    setLoading(true); setError(null); setData(null)
    fetch(`/api/fundamental?code=${encodeURIComponent(kode)}`)
      .then((r) => r.json())
      .then((j) => {
        if (j.error) throw new Error(j.error)
        setData({ tahunan: j.tahunan, dividen: j.dividen, manual: j.manual ?? null })
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Gagal'))
      .finally(() => setLoading(false))
  }, [kode, tick])
  const reload = () => setTick((n) => n + 1)
  return { data, error, loading, reload }
}
