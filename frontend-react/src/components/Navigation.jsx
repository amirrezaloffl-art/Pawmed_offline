import { Link } from 'react-router-dom'
import { ChevronRight, ChevronLeft } from 'lucide-react'
import { usePrefs } from '../lib/prefs.jsx'

export function Breadcrumb({ items }) {
  const { t, dir } = usePrefs()
  const Chevron = dir === 'rtl' ? ChevronLeft : ChevronRight
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-sm">
      {items.map((it, i) => {
        const last = i === items.length - 1
        return (
          <span key={i} className="flex min-w-0 items-center gap-1">
            {it.to && !last ? (
              <Link to={it.to} className="truncate text-ink-450 hover:text-ink-900">{t(it.label)}</Link>
            ) : (
              <span className={`truncate ${last ? 'font-medium text-ink-900' : 'text-ink-450'}`} aria-current={last ? 'page' : undefined}>
                {t(it.label)}
              </span>
            )}
            {!last && <Chevron size={14} className="shrink-0 text-ink-300" aria-hidden />}
          </span>
        )
      })}
    </nav>
  )
}
