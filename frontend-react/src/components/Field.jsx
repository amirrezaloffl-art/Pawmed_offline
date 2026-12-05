import { Children, cloneElement, forwardRef, isValidElement, useEffect, useId, useRef, useState } from 'react'
import { ChevronDown, Check, Plus, Minus } from 'lucide-react'
import { usePrefs } from '../lib/prefs.jsx'
import { toEnDigits } from '../lib/i18n.js'
import { Popover } from './Popover.jsx'
import { DatePicker } from './DatePicker.jsx'
import { TimePicker } from './TimePicker.jsx'
import { expandAt, loadTemplates } from '../modules/templates/snippets.js'

const CONTROL = [
  'w-full rounded-control border bg-sunken text-base text-ink-900',
  'border-line-strong hover:border-ink-300 focus:border-action focus:outline-none',
  'disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-150',
].join(' ')

/** Label + control + helper/error. Pass a render child to receive the id. */
export function Field({ label, hint, error, unit, required, className = '', children }) {
  const id = useId()
  const { t } = usePrefs()
  // Tie the <label> to the control: render-prop children get the id; a single
  // element child without its own id gets it injected (clicking the label focuses it).
  let control = typeof children === 'function' ? children(id) : children
  let forId = id
  if (typeof children !== 'function' && isValidElement(children)) {
    if (children.props.id) forId = children.props.id
    else control = cloneElement(children, { id })
  }
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label htmlFor={forId} className="text-micro font-medium text-ink-450">
          {t(label)}{required && <span className="text-action-ink"> *</span>}
          {unit && <span className="font-normal text-ink-300"> · {t(unit)}</span>}
        </label>
      )}
      {control}
      {error ? <div className="text-caption text-sev-severe">{t(error)}</div>
        : hint && <div className="text-caption text-ink-450">{t(hint)}</div>}
    </div>
  )
}

const STEP_SHADOW = '0 1px 2px rgba(20,32,46,.12), 0 3px 8px -3px rgba(20,32,46,.22)'
// Control classes without the full-width stretch (steppers keep the box content-sized).
const CONTROL_SNUG = CONTROL.replace('w-full ', '')

export const Input = forwardRef(function Input({ className = '', numeric = false, noStepper = false, placeholder, type, value, onChange, disabled, id, min = 0, max, step = 1, ...rest }, ref) {
  const { t } = usePrefs()
  // A date input becomes the calendar-aware picker (respects Jalali/Gregorian).
  if (type === 'date') {
    return (
      <DatePicker id={id} className={className} disabled={disabled}
        placeholder={placeholder} value={value || ''}
        onChange={(iso) => onChange?.({ target: { value: iso } })} />
    )
  }
  // A time input becomes the app-styled time picker.
  if (type === 'time') {
    return (
      <TimePicker id={id} className={className} disabled={disabled}
        placeholder={placeholder} value={value || ''}
        onChange={(v) => onChange?.({ target: { value: v } })} />
    )
  }
  const ph = placeholder ? t(placeholder) : placeholder
  // Numbers typed on a Persian keyboard (۵۰۰) must reach the form as ASCII, or they parse as NaN/0.
  if (numeric && onChange) {
    const parent = onChange
    onChange = (e) => {
      const v = e.target.value, en = toEnDigits(v)
      if (en !== v) e.target.value = en
      parent(e)
    }
  }

  // Numeric fields get − / + stepper circles hugging a content-sized box.
  if (numeric && !noStepper) {
    const bump = (dir) => {
      if (disabled) return
      const base = Number(value)
      let next = (Number.isFinite(base) ? base : 0) + dir * (Number(step) || 1)
      next = Math.round(next * 1000) / 1000
      if (min != null && next < min) next = min
      if (max != null && next > max) next = max
      onChange?.({ target: { value: String(next) } })
    }
    const atMin = min != null && Number(value || 0) <= min
    return (
      <div className="inline-flex max-w-full items-center gap-2">
        <StepButton kind="minus" onClick={() => bump(-1)} disabled={disabled || atMin} label={t('Decrease')} />
        <input ref={ref} id={id} type={type} value={value} onChange={onChange} disabled={disabled}
          min={min} max={max} step={step} inputMode="decimal"
          className={`${CONTROL_SNUG} h-9 w-24 min-w-0 shrink px-2 text-center tnum ${className}`}
          placeholder={ph} {...rest} />
        <StepButton kind="plus" onClick={() => bump(1)} disabled={disabled} label={t('Increase')} />
      </div>
    )
  }

  return (
    <input ref={ref} id={id} type={type} value={value} onChange={onChange} disabled={disabled}
      {...(numeric ? { min, max, step } : {})}
      className={`${CONTROL} h-9 px-3 ${numeric ? 'tnum' : ''} ${className}`}
      placeholder={ph} inputMode={numeric ? 'decimal' : undefined} {...rest} />
  )
})

/** Round −/+ stepper circle. size: md (default) | sm (compact, for inline table rows). */
export function StepButton({ kind, onClick, disabled, label, size = 'md' }) {
  const plus = kind === 'plus'
  const Icon = plus ? Plus : Minus
  const dim = size === 'sm' ? 'h-7 w-7' : 'h-9 w-9'
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label}
      style={{ boxShadow: disabled ? 'none' : STEP_SHADOW }}
      className={[
        'grid shrink-0 place-items-center rounded-full transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed',
        dim,
        plus ? 'bg-action text-on-action hover:bg-action-hover'
             : 'bg-surface text-ink-600 border border-line-strong hover:bg-hover',
      ].join(' ')}>
      <Icon size={size === 'sm' ? 14 : 16} strokeWidth={2.5} aria-hidden />
    </button>
  )
}

/** Multi-line text. Typing ";shortcut" + space expands a saved quick-text snippet (Templates page). */
export const Textarea = forwardRef(function Textarea({ className = '', rows = 4, placeholder, onChange, ...rest }, ref) {
  const { t } = usePrefs()
  const inner = useRef(null)
  const caretAfter = useRef(null)
  useEffect(() => { if (typeof ref === 'function') ref(inner.current); else if (ref) ref.current = inner.current })
  useEffect(() => { loadTemplates() }, [])
  useEffect(() => {
    if (caretAfter.current != null && inner.current) {
      inner.current.setSelectionRange(caretAfter.current, caretAfter.current)
      caretAfter.current = null
    }
  })
  function handle(e) {
    const exp = onChange ? expandAt(e.target.value, e.target.selectionStart) : null
    if (exp) {
      caretAfter.current = exp.caret
      onChange({ ...e, target: { ...e.target, value: exp.text } })
      return
    }
    onChange?.(e)
  }
  return <textarea ref={inner} rows={rows} onChange={handle} className={`${CONTROL} resize-y px-3 py-2 leading-relaxed ${className}`} placeholder={placeholder ? t(placeholder) : placeholder} {...rest} />
})

function flatLabel(node) {
  return Children.toArray(node).map((x) => (typeof x === 'string' || typeof x === 'number' ? String(x) : '')).join('')
}
function extractOptions(children) {
  const items = []
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return
    if (child.type === 'optgroup') {
      Children.forEach(child.props.children, (o) => {
        if (isValidElement(o) && o.type === 'option') items.push({ value: o.props.value ?? '', label: flatLabel(o.props.children), group: child.props.label, disabled: !!o.props.disabled })
      })
    } else if (child.type === 'option') {
      items.push({ value: child.props.value ?? '', label: flatLabel(child.props.children), disabled: !!child.props.disabled })
    }
  })
  return items
}

/** Custom listbox with the same API as a native <select> (value, onChange event, <option> children). */
export const Select = forwardRef(function Select({ className = '', children, value, onChange, disabled, 'aria-label': ariaLabel, ...rest }, ref) {
  const btnRef = useRef(null)
  useEffect(() => { if (typeof ref === 'function') ref(btnRef.current); else if (ref) ref.current = btnRef.current })
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)

  const items = extractOptions(children)
  const curIdx = items.findIndex((o) => String(o.value) === String(value ?? ''))
  const current = curIdx >= 0 ? items[curIdx] : null
  const isPlaceholder = current && current.value === ''

  function commit(i) {
    const o = items[i]
    if (!o || o.disabled) return
    onChange?.({ target: { value: o.value } })
    setOpen(false)
  }
  function openList() { if (disabled) return; setActive(curIdx >= 0 ? curIdx : items.findIndex((o) => !o.disabled)); setOpen(true) }
  function onKey(e) {
    if (disabled) return
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); openList() }
      return
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      let i = active
      for (let n = 0; n < items.length; n++) { i = (i + step + items.length) % items.length; if (!items[i].disabled) break }
      setActive(i)
    } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); commit(active) }
  }

  let lastGroup
  return (
    <>
      <button type="button" ref={btnRef} disabled={disabled} aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openList())} onKeyDown={onKey}
        className={`${CONTROL} flex h-9 items-center ps-3 pe-9 relative ${className}`} {...rest}>
        <span className={`flex-1 truncate text-start ${isPlaceholder || !current ? 'text-ink-300' : ''}`}>{current ? current.label : ''}</span>
        <ChevronDown size={15} className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-ink-450" aria-hidden />
      </button>
      <Popover anchorRef={btnRef} open={open} onClose={() => setOpen(false)} matchWidth maxHeight={300}>
        <ul role="listbox" className="min-w-[8rem] py-1" dir="auto">
          {items.map((o, i) => {
            const showGroup = o.group && o.group !== lastGroup
            lastGroup = o.group
            const selected = String(o.value) === String(value ?? '')
            return (
              <li key={i}>
                {showGroup && <div className="px-3 pb-0.5 pt-2 text-micro font-medium uppercase tracking-wide text-ink-300">{o.group}</div>}
                <button type="button" role="option" aria-selected={selected} disabled={o.disabled}
                  onMouseEnter={() => setActive(i)} onClick={() => commit(i)}
                  className={[
                    'flex w-full items-center gap-2 px-3 py-2 text-start text-sm transition-colors',
                    o.disabled ? 'cursor-not-allowed text-ink-300'
                      : i === active ? 'bg-hover text-ink-900' : 'text-ink-600',
                    selected ? 'font-medium text-action-ink' : '',
                  ].join(' ')}>
                  <span className="flex-1 truncate">{o.label || ' '}</span>
                  {selected && <Check size={15} className="shrink-0 text-action-ink" aria-hidden />}
                </button>
              </li>
            )
          })}
        </ul>
      </Popover>
    </>
  )
})

export function Checkbox({ label, hint, checked, onChange, disabled, className = '' }) {
  const id = useId()
  const { t } = usePrefs()
  return (
    <label htmlFor={id} className={`flex cursor-pointer items-start gap-3 ${disabled ? 'opacity-50' : ''} ${className}`}>
      <input id={id} type="checkbox" checked={checked} disabled={disabled}
        onChange={(e) => onChange?.(e.target.checked)}
        className="mt-0.5 h-[18px] w-[18px] shrink-0 cursor-pointer rounded accent-[var(--action)]" />
      <span>
        <span className="block text-base text-ink-900">{t(label)}</span>
        {hint && <span className="block text-caption text-ink-450">{t(hint)}</span>}
      </span>
    </label>
  )
}

/** Segmented control — tabs / toggles. items: [{ value, label, icon, count }]. */
export function SegmentedControl({ items, value, onChange, size = 'md', className = '', label = 'View' }) {
  const { t } = usePrefs()
  return (
    <div role="tablist" aria-label={t(label)} className={`glass inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-full! p-1 [scrollbar-width:none] ${className}`}>
      {items.map((it) => {
        const active = it.value === value
        const Icon = it.icon
        return (
          <button key={it.value} type="button" role="tab" aria-selected={active}
            aria-label={t(it.label || it.ariaLabel)} title={t(it.ariaLabel)}
            onClick={(e) => { onChange(it.value); e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }) }}
            className={[
              'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-medium transition-colors duration-150',
              size === 'sm' ? 'h-7 px-3 text-sm' : 'h-8 px-4 text-base',
              !it.label ? (size === 'sm' ? 'w-7 px-0!' : 'w-9 px-0!') : '',
              active ? 'bg-action text-on-action' : 'text-ink-600 hover:bg-hover hover:text-ink-900',
            ].join(' ')}>
            {Icon && <Icon size={size === 'sm' ? 14 : 16} aria-hidden />}
            {t(it.label)}
            {it.count != null && <span className={`tnum text-caption ${active ? 'text-on-action/80' : 'text-ink-450'}`}>{it.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
