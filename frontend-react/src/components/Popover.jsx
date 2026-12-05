import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

/**
 * A panel anchored under `anchorRef`, rendered in a portal so it escapes
 * scrollable/overflow-hidden modals. Flips above the trigger when it would
 * overflow the viewport. Closes on outside pointer, Escape, scroll and resize.
 * matchWidth → the panel is at least as wide as the trigger (for selects).
 */
export function Popover({ anchorRef, open, onClose, children, matchWidth = false, maxHeight = 320, align = 'start' }) {
  const panelRef = useRef(null)
  const [pos, setPos] = useState(null)

  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const a = anchorRef.current
      if (!a) return
      const r = a.getBoundingClientRect()
      const vh = window.innerHeight
      const gap = 6
      const panelH = panelRef.current?.offsetHeight || 0
      const below = vh - r.bottom
      const flip = below < Math.min(panelH || maxHeight, maxHeight) + gap && r.top > below
      const top = flip ? Math.max(8, r.top - gap - (panelH || 0)) : r.bottom + gap
      setPos({ top, left: r.left, width: r.width, anchorWidth: r.width, maxH: Math.min(maxHeight, (flip ? r.top : vh - r.bottom) - gap - 8) })
    }
    place()
    const onScroll = () => place()
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onScroll)
    return () => { window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', onScroll) }
  }, [open, anchorRef, maxHeight])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose?.() } }
    const onDown = (e) => {
      if (panelRef.current?.contains(e.target) || anchorRef.current?.contains(e.target)) return
      onClose?.()
    }
    document.addEventListener('keydown', onKey, true)
    document.addEventListener('pointerdown', onDown, true)
    return () => { document.removeEventListener('keydown', onKey, true); document.removeEventListener('pointerdown', onDown, true) }
  }, [open, onClose, anchorRef])

  if (!open || !pos) {
    // Render once invisibly to measure height before first paint position settles.
    if (open) return createPortal(<div ref={panelRef} style={{ position: 'fixed', visibility: 'hidden', top: -9999, left: 0 }}>{children}</div>, document.body)
    return null
  }

  return createPortal(
    <div
      ref={panelRef}
      className="glass-float anim-pop rounded-panel rail-scroll"
      style={{
        position: 'fixed', top: pos.top, left: pos.left, zIndex: 95,
        minWidth: matchWidth ? pos.anchorWidth : undefined,
        maxHeight: pos.maxH, overflowY: 'auto',
      }}
      role="presentation"
    >
      {children}
    </div>,
    document.body,
  )
}
