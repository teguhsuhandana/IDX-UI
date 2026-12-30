import { useCallback, useEffect, useState } from 'react'
import { getDashboard, type Dashboard } from './api'

export function useDashboard() {
  const [data, setData] = useState<Dashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const reload = useCallback(() => {
    setLoading(true)
    getDashboard()
      .then((d) => { setData(d); setError(null) })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Gagal'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { reload() }, [reload])
  return { data, error, loading, reload }
}
