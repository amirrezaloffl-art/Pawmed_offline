import { usePrefs } from '../lib/prefs.jsx'

export function Card({ as: Tag = 'div', panel = false, className = '', children, ...rest }) {
  return (
    <Tag className={`${panel ? 'glass-panel' : 'glass'} ${className}`} {...rest}>
      {children}
    </Tag>
  )
}

export function CardHeader({ title, subtitle, action, className = '' }) {
  return (
    <div className={`flex items-start justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        <div className="text-section font-semibold text-ink-900">{title}</div>
        {subtitle && <div className="mt-0.5 text-sm text-ink-450">{subtitle}</div>}
      </div>
      {action}
    </div>
  )
}

/** A single labelled metric, e.g. dashboard stat tiles. */
export function MetricCard({ label, value, unit, hint, icon: Icon, tone }) {
  const { digits } = usePrefs()
  const shown = (typeof value === 'number' || (typeof value === 'string' && /^[\d,.\s]+$/.test(value))) ? digits(value) : value
  return (
    <div className="glass min-w-0 p-3.5 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0 text-micro font-medium uppercase tracking-wide text-ink-450 sm:text-caption">{label}</span>
        {Icon && <Icon size={17} className="shrink-0 text-ink-300" aria-hidden />}
      </div>
      <div className="mt-1.5 text-[18px] font-semibold leading-tight tnum [overflow-wrap:anywhere] sm:mt-2 sm:text-metric" style={tone ? { color: tone } : { color: 'var(--ink-900)' }}>
        {shown}{unit && <span className="unit">{unit}</span>}
      </div>
      {hint && <div className="mt-1 text-caption text-ink-450 sm:text-sm">{hint}</div>}
    </div>
  )
}
