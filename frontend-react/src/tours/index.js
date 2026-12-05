// Tutorial content, one tour per section. Each step points at an element marked
// `data-tour="<target>"`; a step without a target (or whose target isn't on screen,
// e.g. hidden on a phone) is shown in the middle of the screen instead.
// `alt` names a fallback target (e.g. the phone menu button when the rail is hidden).
// Text is English and goes through t(); Persian is in lib/i18n.js or the area file's `fa`.
//
// One file per area of the app. Each exports:
//   tours  — { <id>: { title, steps: [{ target?, alt?, title, body }] } }
//   routes — [[/regex on location.pathname/, <tour id>], …]
//   fa     — optional { '<English text>': '<Persian>' } for its own texts
import { addTranslations } from '../lib/i18n.js'
import * as gettingStarted from './getting-started.js'
import * as patients from './patients.js'
import * as clinicDay from './clinic-day.js'
import * as departments from './departments.js'
import * as business from './business.js'
import * as admin from './admin.js'

const AREAS = [gettingStarted, patients, clinicDay, departments, business, admin]

export const TOURS = Object.assign({}, ...AREAS.map((a) => a.tours))
const ROUTES = AREAS.flatMap((a) => a.routes || [])
AREAS.forEach((a) => a.fa && addTranslations(a.fa))

export function tourForPath(pathname) {
  const hit = ROUTES.find(([re]) => re.test(pathname))
  return hit ? hit[1] : null
}
