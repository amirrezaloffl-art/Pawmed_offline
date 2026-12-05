import { useEffect, useRef, useState } from 'react'
import { Clock, X } from 'lucide-react'
import { usePrefs } from '../lib/prefs.jsx'
import { Popover } from './Popover.jsx'

const TRIGGER = [
  'flex h-9 w-full items-center gap-2 rounded-control border bg-sunken px-3 text-base text-ink-900',
  'border-line-strong hover:border-ink-300 focus:border-action focus:outline-none',
  'disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-150',
].join(' ')

const pad = (n) => String(n).padStart(2, '0')
const parse = (v) => { const m = /^(\d{1,2}):(\d{2})/.exec(v || ''); return m ? [Math.min(23, +m[1]), Math.min(59, +m[2])] : [null, null] }

/** Time field styled to match the app. value/onChange speak 24h "HH:MM". */
export function TimePicker({ value, onChange, disabled, placeholder, className = '', id }) {
  const { dir, t, digits } = usePrefs()
  const ref = useRef(null)
  const hourRef = useRef(null)
  const minRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [hh, mm] = parse(value)

  const hours = Array.from({ length: 24 }, (_, i) => i)
  const minutes = (() => {
    const s = new Set([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55])
    if (mm != null) s.add(mm)
    return [...s].sort((a, b) => a - b)
  })()

  function set(h, m) { onChange?.(`${pad(h)}:${pad(m)}`) }
  function pickHour(h) { set(h, mm ?? 0) }
  function pickMin(m) { set(hh ?? 0, m) }

  useEffect(() => {
    if (!open) return
    const id2 = setTimeout(() => {
      hourRef.current?.scrollIntoView({ block: 'center' })
      minRef.current?.scrollIntoView({ block: 'center' })
    }, 0)
    return () => clearTimeout(id2)
  }, [open])

  const Col = ({ title, items, sel, onPick, selRef }) => (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="px-2 pb-1 text-center text-micro font-medium uppercase tracking-wide text-ink-450">{title}</div>
      <ul className="rail-scroll max-h-56 overflow-y-auto px-1 pb-1" dir="ltr">
        {items.map((n) => {
          const active = n === sel
          return (
            <li key={n}>
              <button type="button" ref={active ? selRef : null} onClick={() => onPick(n)}
                className={`mb-0.5 flex w-full items-center justify-center rounded-control py-1.5 text-sm tabular-nums transition-colors ${active ? 'bg-action font-semibold text-on-action' : 'text-ink-700 hover:bg-hover'}`}>
                {digits(pad(n))}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )

  return (
    <div className={`relative ${className}`}>
      <button type="button" id={id} ref={ref} disabled={disabled} onClick={() => !disabled && setOpen(true)}
        className={`${TRIGGER} ${value && !disabled ? 'pe-9' : ''}`} aria-haspopup="dialog" aria-expanded={open}>
        <Clock size={15} className="shrink-0 text-ink-450" aria-hidden />
        <span className={`flex-1 truncate text-start tnum ${value ? '' : 'text-ink-300'}`}>
          {value && hh != null ? `${digits(pad(hh))}:${digits(pad(mm))}` : (placeholder || t('Pick a time'))}
        </span>
      </button>
      {value && !disabled && (
        <button type="button" aria-label={t('Clear')} onClick={() => onChange?.('')}
          className="absolute end-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-ink-300 hover:bg-hover hover:text-ink-600">
          <X size={14} />
        </button>
      )}

      <Popover anchorRef={ref} open={open} onClose={() => setOpen(false)} maxHeight={300}>
        <div className="w-[200px] p-2" dir={dir}>
          <div className="flex gap-1">
            <Col title={t('Hour')} items={hours} sel={hh} onPick={pickHour} selRef={hourRef} />
            <div className="w-px bg-line" aria-hidden />
            <Col title={t('Minute')} items={minutes} sel={mm} onPick={pickMin} selRef={minRef} />
          </div>
          <div className="mt-1 flex items-center justify-between border-t border-line pt-2">
            <button type="button" onClick={() => { const d = new Date(); set(d.getHours(), d.getMinutes()) }}
              className="h-7 rounded-control px-2.5 text-sm font-medium text-action-ink hover:bg-hover">{t('Now')}</button>
            <button type="button" onClick={() => setOpen(false)} className="h-7 rounded-control px-2.5 text-sm text-ink-600 hover:bg-hover">{t('Done')}</button>
          </div>
        </div>
      </Popover>
    </div>
  )
}
