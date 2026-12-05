import { AlertTriangle, Info, Loader2, OctagonAlert } from 'lucide-react'
import { usePrefs } from '../lib/prefs.jsx'

export function Spinner({ label = 'Loading', className = '' }) {
  const { t } = usePrefs()
  return (
    <div className={`flex items-center justify-center gap-2.5 py-10 text-sm text-ink-450 ${className}`} role="status">
      <Loader2 size={18} className="spin" aria-hidden /> {t(label)}
    </div>
  )
}

/** Inline notice. Tone is information / caution / error — not clinical severity. */
export function Notice({ tone = 'info', title, children, action, className = '' }) {
  const map = {
    info: { Icon: Info, bg: 'var(--info-bg)', fg: 'var(--action-ink)' },
    warn: { Icon: AlertTriangle, bg: 'var(--warn-bg)', fg: 'var(--sev-mild)' },
    error: { Icon: OctagonAlert, bg: 'var(--danger-bg)', fg: 'var(--sev-severe)' },
  }[tone]
  return (
    <div
      className={`flex items-start gap-3 rounded-control border px-4 py-3 ${className}`}
      style={{ background: map.bg, borderColor: `color-mix(in srgb, ${map.fg} 28%, transparent)` }}
      role={tone === 'error' ? 'alert' : undefined}
    >
      <map.Icon size={17} className="mt-0.5 shrink-0" style={{ color: map.fg }} aria-hidden />
      <div className="min-w-0 flex-1 text-sm text-ink-600">
        {title && <div className="font-medium text-ink-900">{title}</div>}
        {children}
      </div>
      {action}
    </div>
  )
}

/** Empty state: what belongs here, a line of guidance, one action. */
export function EmptyState({ title, hint, action, icon: Icon, compact = false }) {
  const { t } = usePrefs()
  return (
    <div className={`flex flex-col items-center text-center ${compact ? 'py-6' : 'py-12'}`}>
      {Icon && (
        <span className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-full bg-sunken text-ink-450">
          <Icon size={20} aria-hidden />
        </span>
      )}
      <div className="text-card font-semibold text-ink-900">{typeof title === 'string' ? t(title) : title}</div>
      {hint && <div className="mt-1 max-w-sm text-sm text-ink-450">{typeof hint === 'string' ? t(hint) : hint}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

/** Tooltip on hover AND keyboard focus. */
export function Tooltip({ label, children, side = 'top', className = '' }) {
  const pos = {
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
    right: 'left-full top-1/2 -translate-y-1/2 ms-3',
    left: 'right-full top-1/2 -translate-y-1/2 me-3',
  }[side]
  return (
    <span className={`group/tt relative inline-flex ${className}`}>
      {children}
      <span
        role="tooltip"
        className={`glass-float pointer-events-none absolute z-50 whitespace-nowrap rounded-control px-2.5 py-1 text-caption font-medium text-ink-900 opacity-0 transition-opacity duration-150 group-hover/tt:opacity-100 group-focus-within/tt:opacity-100 ${pos}`}
      >
        {label}
      </span>
    </span>
  )
}

export function Skeleton({ className = '' }) {
  return <div className={`animate-pulse rounded-control bg-sunken ${className}`} aria-hidden />
}
