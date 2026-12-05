import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { usePrefs } from '../lib/prefs.jsx'

/**
 * Glass-float modal. Esc + backdrop close. size: sm | md | lg.
 * Rendered in a portal on <body> so it always sits above the top bar.
 * Phones get a bottom sheet; header + footer stay pinned while the body scrolls.
 */
export function Modal({ open, onClose, title, children, footer, size = 'md' }) {
  const { t } = usePrefs()
  const panelRef = useRef(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    if (!open) return
    const prevFocus = document.activeElement
    const onKey = (e) => { if (e.key === 'Escape') closeRef.current?.() }
    window.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // Move focus into the dialog unless a field inside already grabbed it (autoFocus).
    requestAnimationFrame(() => {
      const panel = panelRef.current
      if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true })
    })
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      if (prevFocus && typeof prevFocus.focus === 'function') prevFocus.focus({ preventScroll: true })
    }
  }, [open])

  if (!open) return null
  const max = { sm: 'sm:max-w-sm', md: 'sm:max-w-xl', lg: 'sm:max-w-3xl' }[size]
  const shownTitle = typeof title === 'string' ? t(title) : title

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-start sm:px-4 sm:py-[6vh]" role="dialog" aria-modal="true" aria-label={shownTitle}>
      <div className="absolute inset-0 bg-black/45" onClick={onClose} />
      <div ref={panelRef} tabIndex={-1}
        className={`glass-float anim-modal relative flex max-h-[92dvh] w-full flex-col rounded-t-panel rounded-b-none outline-none sm:max-h-[88vh] sm:rounded-panel ${max}`}>
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5 sm:py-3.5">
          <h2 className="min-w-0 truncate text-section font-semibold text-ink-900">{shownTitle}</h2>
          <button type="button" onClick={onClose} aria-label={t('Close')} className="-me-1 shrink-0 rounded-full p-2 text-ink-450 hover:bg-hover hover:text-ink-900"><X size={18} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">{children}</div>
        {footer && (
          <div data-tour="modal-footer" className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
