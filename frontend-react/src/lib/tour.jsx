import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { TOURS, tourForPath } from '../tours/index.js'

// First-time tutorials: one tour per section of the app. A tour opens by itself
// the first time its page is visited, can be skipped, and can be replayed from
// the graduation-cap button in the top bar. What has been seen is remembered in
// this browser (localStorage), per tour.

const SEEN_PREFIX = 'pawmed.tour.'
const OFF_KEY = 'pawmed.tour.off'   // "Turn off tutorials": no tour opens by itself any more

const read = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v) } catch { /* private mode */ } }

const TourCtx = createContext(null)

export function TourProvider({ children }) {
  const [active, setActive] = useState(null)   // { id, step }

  const start = useCallback((id) => { if (TOURS[id]) setActive({ id, step: 0 }) }, [])
  const finish = useCallback(() => {
    setActive((a) => { if (a) write(SEEN_PREFIX + a.id, 'done'); return null })
  }, [])
  const turnOff = useCallback(() => { write(OFF_KEY, '1'); finish() }, [finish])
  const go = useCallback((step) => setActive((a) => (a ? { ...a, step } : a)), [])
  const resetAll = useCallback(() => {
    write(OFF_KEY, null)
    Object.keys(TOURS).forEach((id) => write(SEEN_PREFIX + id, null))
  }, [])

  const value = useMemo(() => ({
    active, tour: active ? TOURS[active.id] : null, start, finish, turnOff, go, resetAll,
    seen: (id) => read(SEEN_PREFIX + id) === 'done',
    off: () => read(OFF_KEY) === '1',
  }), [active, start, finish, turnOff, go, resetAll])
  return <TourCtx.Provider value={value}>{children}</TourCtx.Provider>
}

export function useTour() {
  return useContext(TourCtx)
}

/** Opens the current page's tour the first time the page is visited. */
export function useRouteTour(pathname) {
  const { start, seen, off, active } = useTour()
  const id = tourForPath(pathname)
  useEffect(() => {
    // auto: false — the page starts the tour itself (e.g. once a patient is chosen).
    if (!id || TOURS[id].auto === false || active || off() || seen(id)) return
    // Give the page a moment to load its data, so the highlighted parts exist.
    const timer = setTimeout(() => start(id), 900)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])
  return id
}

/** Opens a tour the first time something appears (e.g. a form in a modal). */
export function useTourOnce(id, when) {
  const { start, seen, off, active } = useTour() || {}
  useEffect(() => {
    if (!when || !start || active || off() || seen(id)) return
    const timer = setTimeout(() => start(id), 500)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, when])
}
