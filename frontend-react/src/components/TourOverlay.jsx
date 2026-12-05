import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { usePrefs } from '../lib/prefs.jsx'
import { useTour } from '../lib/tour.jsx'
import { Button } from './Button.jsx'

const GAP = 12      // between the highlighted part and the pop-up
const PAD = 6       // spotlight padding around the target
const EDGE = 12     // keep the pop-up this far from the screen edges

/** The visible element marked data-tour=<name>, if any. */
function findTarget(name) {
  if (!name) return null
  for (const el of document.querySelectorAll(`[data-tour="${name}"]`)) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) return el
  }
  return null
}

function targetOf(step) {
  return findTarget(step?.target) || findTarget(step?.alt)
}

/** Spotlight + pop-up for the running tutorial step. */
export function TourOverlay() {
  const { active, tour, go, finish, turnOff } = useTour()
  const { t, digits } = usePrefs()
  const [rect, setRect] = useState(null)
  const [pos, setPos] = useState(null)
  const boxRef = useRef(null)
  const nextRef = useRef(null)

  const step = tour && active ? tour.steps[active.step] : null
  const last = tour ? active.step === tour.steps.length - 1 : false

  // Bring the target into view when the step changes, then follow it (scroll, resize, layout shifts).
  useEffect(() => {
    if (!step) return
    const el = targetOf(step)
    el?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' })
    let raf
    const tick = () => {
      const cur = targetOf(step)
      const r = cur ? cur.getBoundingClientRect() : null
      setRect((prev) => {
        if (!r) return prev === null ? prev : null
        if (prev && Math.abs(prev.top - r.top) < 0.5 && Math.abs(prev.left - r.left) < 0.5 && prev.width === r.width && prev.height === r.height) return prev
        return { top: r.top, left: r.left, width: r.width, height: r.height }
      })
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [step])

  // Place the pop-up below the target, else above, else beside it; centred when there's no target.
  useLayoutEffect(() => {
    const box = boxRef.current
    if (!step || !box) return
    const vw = window.innerWidth, vh = window.innerHeight
    const bw = box.offsetWidth, bh = box.offsetHeight
    if (vw < 640) { setPos(null); return }             // phone: a sheet at the top or bottom
    if (!rect) { setPos({ top: (vh - bh) / 2, left: (vw - bw) / 2 }); return }
    const clampX = (x) => Math.min(Math.max(x, EDGE), vw - bw - EDGE)
    const clampY = (y) => Math.min(Math.max(y, EDGE), vh - bh - EDGE)
    const cx = rect.left + rect.width / 2 - bw / 2
    if (rect.top + rect.height + PAD + GAP + bh <= vh - EDGE) setPos({ top: rect.top + rect.height + PAD + GAP, left: clampX(cx) })
    else if (rect.top - PAD - GAP - bh >= EDGE) setPos({ top: rect.top - PAD - GAP - bh, left: clampX(cx) })
    else if (rect.left + rect.width + PAD + GAP + bw <= vw - EDGE) setPos({ top: clampY(rect.top), left: rect.left + rect.width + PAD + GAP })
    else if (rect.left - PAD - GAP - bw >= EDGE) setPos({ top: clampY(rect.top), left: rect.left - PAD - GAP - bw })
    else setPos({ top: clampY(vh - bh - EDGE), left: clampX(cx) })
  }, [rect, step])

  // Keyboard: Esc skips, arrows move between steps.
  useEffect(() => {
    if (!step) return
    const onKey = (e) => {
      // Captured first and stopped, so Esc closes the tour but not a dialog underneath it.
      if (['Escape', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.stopImmediatePropagation()
      if (e.key === 'Escape') { e.preventDefault(); finish() }
      const fwd = document.documentElement.dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight'
      const back = fwd === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft'
      if (e.key === fwd) { e.preventDefault(); last ? finish() : go(active.step + 1) }
      if (e.key === back && active.step > 0) { e.preventDefault(); go(active.step - 1) }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [step, last, active, go, finish])

  // Focus Next once the pop-up is placed (a hidden element can't take focus).
  useEffect(() => { if (step) nextRef.current?.focus({ preventScroll: true }) }, [step, pos])

  if (!step) return null
  // Phones: a sheet at the bottom (or top, when the highlighted part is low on the screen).
  const phone = window.innerWidth < 640
  const lowTarget = rect && rect.top + rect.height / 2 > window.innerHeight / 2
  const centred = phone ? { left: 12, right: 12, width: 'auto', ...(lowTarget ? { top: 12 } : { bottom: 12 }) }
    : { visibility: 'hidden' }   // measured first, then placed
  const total = tour.steps.length
  const first = active.step === 0
  return (
    <div className="fixed inset-0 z-[90]" aria-live="polite">
      {/* Clicks outside the pop-up are blocked so the page isn't changed mid-tour. */}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} aria-hidden />
      {rect ? (
        <div className="pointer-events-none absolute rounded-[18px] ring-2 ring-action transition-all duration-200"
          style={{ top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2,
            boxShadow: '0 0 0 9999px rgba(8, 12, 20, 0.55)' }} aria-hidden />
      ) : <div className="absolute inset-0 bg-[rgba(8,12,20,0.55)]" aria-hidden />}

      <div ref={boxRef} role="dialog" aria-modal="true" aria-labelledby="tour-title"
        className="glass-float anim-modal pointer-events-auto absolute w-[min(360px,calc(100vw-24px))] rounded-panel p-4 sm:p-5"
        style={pos ? { top: pos.top, left: pos.left } : centred}>
        <div className="mb-1 flex items-start justify-between gap-3">
          <div>
            <div className="text-micro font-medium uppercase tracking-wide text-action-ink">{t(tour.title)} · {digits(active.step + 1)}/{digits(total)}</div>
            <h2 id="tour-title" className="mt-1 text-section font-semibold text-ink-900">{t(step.title)}</h2>
          </div>
          <button type="button" onClick={finish} aria-label={t('Skip tutorial')} className="-me-1 -mt-1 rounded-full p-1.5 text-ink-450 hover:bg-hover hover:text-ink-900"><X size={16} /></button>
        </div>
        <p className="text-sm leading-relaxed text-ink-600">{t(step.body)}</p>

        <div className="mt-3 flex gap-1" aria-hidden>
          {tour.steps.map((_, i) => <span key={i} className={`h-1 flex-1 rounded-full ${i <= active.step ? 'bg-action' : 'bg-line'}`} />)}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          {last ? <span /> : (
            <span className="flex flex-wrap gap-x-3 gap-y-1">
              <button type="button" onClick={finish} className="text-sm text-ink-450 hover:text-ink-900">{t('Skip tutorial')}</button>
              {first && <button type="button" onClick={turnOff} className="text-sm text-ink-450 hover:text-ink-900">{t('Don’t show tutorials')}</button>}
            </span>
          )}
          <div className="flex gap-2">
            {!first && <Button size="sm" variant="secondary" onClick={() => go(active.step - 1)}>{t('Back')}</Button>}
            <Button size="sm" ref={nextRef} onClick={() => (last ? finish() : go(active.step + 1))}>
              {last ? t('Done') : first ? t('Start the tour') : t('Next')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
