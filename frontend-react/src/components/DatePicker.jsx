import { useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { usePrefs } from '../lib/prefs.jsx'
import { Popover } from './Popover.jsx'
import { monthGrid, dayNum, monthLabel, addMonths, isToday, isoDay, parseIso } from '../lib/calendar.js'

const TRIGGER = [
  'flex h-9 w-full items-center gap-2 rounded-control border bg-sunken px-3 text-base text-ink-900',
  'border-line-strong hover:border-ink-300 focus:border-action focus:outline-none',
  'disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-150',
].join(' ')

const WD = {
  fa: { jalali: ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'], gregorian: ['ی', 'د', 'س', 'چ', 'پ', 'ج', 'ش'] },
  en: { jalali: ['Sa', 'Su', 'Mo', 'Tu', 'We', 'Th', 'Fr'], gregorian: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] },
}

/** Calendar-aware date field. value/onChange speak ISO "YYYY-MM-DD" (Gregorian). */
export function DatePicker({ value, onChange, disabled, placeholder, className = '', id }) {
  const { calendar, dir, fmt, t, digits, lang } = usePrefs()
  const ref = useRef(null)
  const [open, setOpen] = useState(false)
  const [cursor, setCursor] = useState(() => parseIso(value) || new Date())

  const Prev = dir === 'rtl' ? ChevronRight : ChevronLeft
  const Next = dir === 'rtl' ? ChevronLeft : ChevronRight
  const weekdays = (WD[lang === 'fa' ? 'fa' : 'en'] || WD.en)[calendar]
  const selectedIso = parseIso(value) ? isoDay(parseIso(value)) : null

  function openPicker() {
    if (disabled) return
    setCursor(parseIso(value) || new Date())
    setOpen(true)
  }
  function pick(date) { onChange?.(isoDay(date)); setOpen(false) }

  return (
    <div className={`relative ${className}`}>
      <button type="button" id={id} ref={ref} disabled={disabled} onClick={openPicker}
        className={`${TRIGGER} ${value && !disabled ? 'pe-9' : ''}`} aria-haspopup="dialog" aria-expanded={open}>
        <CalendarDays size={15} className="shrink-0 text-ink-450" aria-hidden />
        <span className={`flex-1 truncate text-start ${value ? '' : 'text-ink-300'}`}>
          {value ? fmt(value, { mode: 'short' }) : (placeholder || t('Pick a date'))}
        </span>
      </button>
      {value && !disabled && (
        <button type="button" aria-label={t('Clear')} onClick={() => onChange?.('')}
          className="absolute end-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-ink-300 hover:bg-hover hover:text-ink-600">
          <X size={14} />
        </button>
      )}

      <Popover anchorRef={ref} open={open} onClose={() => setOpen(false)} maxHeight={360}>
        <div className="w-[268px] p-3" dir={dir}>
          <div className="mb-2 flex items-center gap-1">
            <button type="button" aria-label={t('Previous month')} onClick={() => setCursor((c) => addMonths(c, -1, calendar))}
              className="inline-flex h-8 w-8 items-center justify-center rounded-control text-ink-600 hover:bg-hover"><Prev size={17} /></button>
            <div className="flex-1 text-center text-sm font-semibold text-ink-900">{digits(monthLabel(cursor, calendar))}</div>
            <button type="button" aria-label={t('Next month')} onClick={() => setCursor((c) => addMonths(c, 1, calendar))}
              className="inline-flex h-8 w-8 items-center justify-center rounded-control text-ink-600 hover:bg-hover"><Next size={17} /></button>
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {weekdays.map((w, i) => <div key={i} className="pb-1 text-center text-micro font-medium text-ink-450">{w}</div>)}
            {monthGrid(cursor, calendar).map((cell, i) => {
              const iso = isoDay(cell.date)
              const selected = iso === selectedIso
              const today = isToday(cell.date)
              return (
                <button key={i} type="button" onClick={() => pick(cell.date)}
                  className={[
                    'flex h-8 items-center justify-center rounded-control text-sm tabular-nums transition-colors',
                    selected ? 'bg-action text-on-action font-semibold'
                      : cell.inMonth ? 'text-ink-900 hover:bg-hover' : 'text-ink-300 hover:bg-hover',
                    !selected && today ? 'ring-1 ring-action' : '',
                  ].join(' ')}>
                  {digits(dayNum(cell.date, calendar))}
                </button>
              )
            })}
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
            <button type="button" onClick={() => pick(new Date())} className="h-7 rounded-control px-2.5 text-sm font-medium text-action-ink hover:bg-hover">{t('Today')}</button>
            <button type="button" onClick={() => setOpen(false)} className="h-7 rounded-control px-2.5 text-sm text-ink-600 hover:bg-hover">{t('Close')}</button>
          </div>
        </div>
      </Popover>
    </div>
  )
}
