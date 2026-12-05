// Date formatting in the user's chosen calendar (Jalali / Gregorian).
import { format as gFormat } from 'date-fns'
import { format as jFormat } from 'date-fns-jalali'
import { enUS as jEnUS } from 'date-fns-jalali/locale/en-US'
import { faIR as gFaIR } from 'date-fns/locale/fa-IR'
import { getLang } from './i18n.js'

/** Locale so month/weekday names follow the UI language, not the calendar
 *  (English UI + Jalali → "Mehr"; Persian UI + Gregorian → "اکتبر"). */
export function dateLocale(calendar) {
  const fa = getLang() === 'fa'
  if (calendar === 'jalali') return fa ? undefined : jEnUS
  return fa ? gFaIR : undefined
}

export function otherCalendar(c) { return c === 'jalali' ? 'gregorian' : 'jalali' }

function toDate(v) {
  if (v == null || v === '') return null
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v
  // Accept ISO date / datetime or Jalali "YYYY/MM/DD" (best-effort → Gregorian ISO already stored).
  const d = new Date(v)
  return isNaN(d.getTime()) ? null : d
}

/**
 * formatDate(value, { calendar, mode })
 *   mode: 'short' (default) | 'long' | 'month' | 'time' | 'full'
 */
export function formatDate(value, { calendar = 'jalali', mode = 'short' } = {}) {
  const d = toDate(value)
  if (!d) return '—'
  const f = calendar === 'jalali' ? jFormat : gFormat
  const pat = {
    short: 'yyyy/MM/dd',
    long: calendar === 'jalali' ? 'd MMMM yyyy' : 'MMM d, yyyy',
    month: 'MMMM yyyy',
    time: 'HH:mm',
    full: calendar === 'jalali' ? 'EEEE d MMMM yyyy' : 'EEEE, MMM d, yyyy',
  }[mode] || 'yyyy/MM/dd'
  try { return f(d, pat, { locale: dateLocale(calendar) }) } catch { return '—' }
}

export function ageText(years) {
  if (years == null) return ''
  if (years < 1) return '< 1 yr'
  return `${Math.round(years)} yr${years >= 2 ? 's' : ''}`
}
