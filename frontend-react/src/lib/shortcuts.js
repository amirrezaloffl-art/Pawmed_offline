import { useEffect } from 'react'

// Two-key chords for the front desk ("G" then a page, "N" then a new record).
const GO = { d: '/', p: '/patients', a: '/appointments', b: '/billing', c: '/cash-desk', h: '/hospital', i: '/inventory', r: '/reports' }
const NEW = { a: '/appointments?new=1', i: '/billing?new=1', p: '/patients?new=1' }
const CHORD_MS = 1200

/**
 * Global keyboard shortcuts: Ctrl/Cmd+K or "/" opens search, "?" opens help,
 * G+key goes to a page, N+key starts a new record. Ignored while typing.
 * Uses e.code so the chords also work with a Persian keyboard layout.
 */
export function useGlobalShortcuts({ openPalette, openHelp, navigate }) {
  useEffect(() => {
    let pending = null
    let timer = null
    const reset = () => { pending = null; clearTimeout(timer) }
    function onKey(e) {
      const tag = (e.target.tagName || '').toLowerCase()
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K' || e.code === 'KeyK')) {
        e.preventDefault(); reset(); openPalette?.(); return
      }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return
      if (document.querySelector('[role=dialog][aria-modal=true]')) return // a dialog owns the keyboard
      const key = (e.code || '').startsWith('Key') ? e.code.slice(3).toLowerCase() : e.key.toLowerCase()
      if (pending) {
        const map = pending === 'g' ? GO : NEW
        reset()
        if (map[key]) { e.preventDefault(); navigate?.(map[key]) }
        return
      }
      if (e.key === '/' || (e.code === 'Slash' && !e.shiftKey)) { e.preventDefault(); openPalette?.(); return }
      if (e.key === '?') { e.preventDefault(); openHelp?.(); return }
      if (key === 'g' || key === 'n') { pending = key; timer = setTimeout(reset, CHORD_MS) }
    }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey); clearTimeout(timer) }
  }, [openPalette, openHelp, navigate])
}
