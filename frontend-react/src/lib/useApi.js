import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api.js'

/** GET `path` (null = skip). Refetches keep the previous data on screen; use
 *  `refreshing` to dim the stale render. */
export function useApi(path, { interval } = {}) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(Boolean(path))
  const [refreshing, setRefreshing] = useState(false)
  const alive = useRef(true)
  const current = useRef(path)

  const load = useCallback(async () => {
    const p = current.current
    if (!p) return
    setRefreshing(true)
    try {
      const d = await api.get(p)
      if (alive.current && current.current === p) { setData(d); setError(null) }
    } catch (e) {
      if (alive.current && current.current === p) setError(e)
    } finally {
      if (alive.current && current.current === p) { setLoading(false); setRefreshing(false) }
    }
  }, [])

  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  useEffect(() => {
    current.current = path
    setData(null)
    setError(null)
    setLoading(Boolean(path))
    load()
  }, [path, load])

  useEffect(() => {
    if (!interval || !path) return
    const t = setInterval(load, interval)
    return () => clearInterval(t)
  }, [interval, path, load])

  return { data, error, loading, refreshing, reload: load, setData }
}
