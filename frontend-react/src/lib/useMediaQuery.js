import { useEffect, useState } from 'react'

/** True while the media query matches; re-renders on change. */
export function useMediaQuery(query) {
  const get = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false)
  const [matches, setMatches] = useState(get)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setMatches(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return matches
}

/** Phone-width layout (below Tailwind's `sm`). */
export const useIsPhone = () => useMediaQuery('(max-width: 639.98px)')
