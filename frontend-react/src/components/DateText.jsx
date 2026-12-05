import { usePrefs } from '../lib/prefs.jsx'

/** A date in the user's calendar, with the other calendar on hover. */
export function DateText({ value, mode = 'short', className = '' }) {
  const { fmt, fmtOther, calendar, t } = usePrefs()
  if (!value) return <span className={className}>—</span>
  const other = fmtOther(value, { mode })
  return (
    <time
      dateTime={typeof value === 'string' ? value : undefined}
      title={`${t(calendar === 'jalali' ? 'Gregorian' : 'Solar')}: ${other}`}
      className={`tnum ${className}`}
    >
      {fmt(value, { mode })}
    </time>
  )
}
