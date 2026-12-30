import { useEffect, useState } from 'react'
import type { Tahunan, Dividen } from './gates'

export function useFundamental(kode: string) {
  const [data, setData] = useState<{ tahunan: Tahunan[]; dividen: Dividen[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (!kode) return
    setLoading(true); setError(null); setData(null)
    fetch(`/api/fundamental?code=${encodeURIComponent(kode)}`)
      .then((r) => r.json())
      .then((j) => {
        if (j.error) throw new Error(j.error)
        setData({ tahunan: j.tahunan, dividen: j.dividen })
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Gagal'))
      .finally(() => setLoading(false))
  }, [kode])
  return { data, error, loading }
}
