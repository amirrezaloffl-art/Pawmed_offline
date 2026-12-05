import { OctagonAlert } from 'lucide-react'
import { Button } from './Button.jsx'
import { usePrefs } from '../lib/prefs.jsx'

export function PageHeader({ title, subtitle, actions, children }) {
  const { t } = usePrefs()
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
      <div className="min-w-0">
        <h1 className="text-page font-semibold text-ink-900 [overflow-wrap:anywhere]">{typeof title === 'string' ? t(title) : title}</h1>
        {subtitle && <p className="mt-1 text-base text-ink-450">{typeof subtitle === 'string' ? t(subtitle) : subtitle}</p>}
        {children}
      </div>
      {actions && <div data-tour="page-actions" className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function LoadError({ error, onRetry }) {
  const { t } = usePrefs()
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <span className="inline-flex h-11 w-11 items-center justify-center rounded-full" style={{ background: 'var(--danger-bg)', color: 'var(--sev-severe)' }}>
        <OctagonAlert size={20} aria-hidden />
      </span>
      <div className="text-card font-semibold text-ink-900">{t('Couldn’t load this.')}</div>
      <div className="max-w-sm text-sm text-ink-450">{String(error?.message || error || t('Something went wrong.'))}</div>
      {onRetry && <Button variant="secondary" onClick={onRetry}>{t('Try again')}</Button>}
    </div>
  )
}
