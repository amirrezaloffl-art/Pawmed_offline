// Treatment-sheet scheduling for an admission.
// treatment: { id, name, dose, route, times:["08:00","20:00"], notes, active, homeCare, startDay?, stopDay? }
// administration: { treatmentId, scheduledIso:"2026-10-21T08:00", givenIso, by, note, skipped }
import { isoDay } from '../../lib/calendar.js'

const GRACE_MIN = 30 // a dose turns "overdue" this long after its scheduled time

export const newId = () => Math.random().toString(36).slice(2, 10)
export const todayIso = () => isoDay(new Date())

export function daysIn(a) {
  const start = new Date(a.admittedAtIso)
  const end = a.dischargedAtIso ? new Date(a.dischargedAtIso) : new Date()
  if (Number.isNaN(start.getTime())) return 1
  const d0 = new Date(start.getFullYear(), start.getMonth(), start.getDate())
  const d1 = new Date(end.getFullYear(), end.getMonth(), end.getDate())
  return Math.round((d1 - d0) / 86400000) + 1
}

function activeOn(tr, day) {
  if (tr.active === false) return false
  if (tr.startDay && day < tr.startDay) return false
  if (tr.stopDay && day > tr.stopDay) return false
  return true
}

/** Every scheduled dose for `day` with its state: given | skipped | overdue | due. */
export function slotsFor(a, day = todayIso(), now = new Date()) {
  const admin = a.administrations || []
  const out = []
  for (const tr of a.treatments || []) {
    if (!activeOn(tr, day)) continue
    for (const time of tr.times || []) {
      const scheduledIso = `${day}T${time}`
      const rec = admin.find((x) => x.treatmentId === tr.id && x.scheduledIso === scheduledIso)
      let state = 'due'
      if (rec?.skipped) state = 'skipped'
      else if (rec?.givenIso) state = 'given'
      else if (new Date(scheduledIso).getTime() + GRACE_MIN * 60000 < now.getTime()) state = 'overdue'
      out.push({ treatmentId: tr.id, name: tr.name, dose: tr.dose, route: tr.route, time, scheduledIso, rec, state })
    }
  }
  return out.sort((x, y) => x.time.localeCompare(y.time))
}

export const dueToday = (a) => (a.status === 'admitted' ? slotsFor(a) : [])
