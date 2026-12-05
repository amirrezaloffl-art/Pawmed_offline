// Month-grid helpers that follow the active calendar. Jalali weeks start on
// Saturday and Jalali month boundaries; Gregorian weeks start on Sunday.
import * as g from 'date-fns'
import * as j from 'date-fns-jalali'
import { dateLocale } from './date.js'

function lib(calendar) { return calendar === 'jalali' ? j : g }
function weekStart(calendar) { return calendar === 'jalali' ? 6 : 0 } // Sat vs Sun

export function monthGrid(cursor, calendar) {
  const L = lib(calendar)
  const first = L.startOfMonth(cursor)
  const start = L.startOfWeek(first, { weekStartsOn: weekStart(calendar) })
  const cells = []
  for (let i = 0; i < 42; i++) {
    const date = L.addDays(start, i)
    cells.push({ date, inMonth: L.isSameMonth(date, cursor) })
  }
  while (cells.length > 35 && !cells.slice(cells.length - 7).some((c) => c.inMonth)) cells.length -= 7
  return cells
}

export const WEEKDAYS = {
  jalali: ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
  gregorian: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
}

export function dayNum(date, calendar) { return lib(calendar).format(date, 'd') }
export function monthLabel(date, calendar) { return lib(calendar).format(date, 'MMMM yyyy', { locale: dateLocale(calendar) }) }
/** First day of the current month in the active calendar, as "YYYY-MM-DD" (Gregorian ISO). */
export function monthStartIso(calendar, now = new Date()) { return isoDay(lib(calendar).startOfMonth(now)) }
export function addMonths(date, n, calendar) { return lib(calendar).addMonths(date, n) }
export function isSameDay(a, b) { return g.isSameDay(a, b) }
export function isToday(d) { return g.isToday(d) }

/** date portion "YYYY-MM-DD" of a Gregorian Date (for grouping appointments). */
export function isoDay(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
export function parseIso(s) { const d = new Date(s); return Number.isNaN(d.getTime()) ? null : d }
export function fmtTime(s) {
  const d = parseIso(s); if (!d) return ''
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

/** Any stored day — ISO "2026-10-21…" or legacy Jalali "1405/07/29" — as ISO "YYYY-MM-DD" (null if neither). */
export function toIsoDay(v) {
  if (typeof v !== 'string') return null
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10)
  const m = v.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/)
  if (!m) return null
  const y = Number(m[1])
  // Jalali years are < 1700; anything later is a slash-formatted Gregorian date.
  const d = y < 1700 ? j.newDate(y, Number(m[2]) - 1, Number(m[3])) : new Date(y, Number(m[2]) - 1, Number(m[3]))
  return Number.isNaN(d.getTime()) ? null : isoDay(d)
}
