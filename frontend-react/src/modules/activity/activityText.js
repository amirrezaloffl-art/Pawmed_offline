import { hasTranslation } from '../../lib/i18n.js'

// Activity-log rows are written by the server in English ("invoice.archive",
// "Invoice archived — INV-1066 (Luna)"). These turn them into readable,
// translatable text without touching the stored log.

const ACTIONS = {
  'appointment.created': 'Appointment booked', 'appointment.completed': 'Appointment completed',
  'appointment.cancelled': 'Appointment cancelled', 'appointment.no_show': 'No-show',
  'invoice.created': 'Invoice created', 'invoice.paid': 'Invoice paid', 'invoice.archive': 'Invoice voided',
  'payment.payment': 'Payment', 'payment.refund': 'Refund', 'payment.deposit': 'Deposit', 'payment.credit': 'Credit used',
  'payment.void': 'Payment voided', 'cashdesk.close': 'Day closed', 'cashdesk.reopen': 'Day reopened',
  'owner.add': 'Owner added', 'pet.add': 'Patient added', 'pet.created': 'Patient added', 'pet.archive': 'Patient archived',
  'record.created': 'Record created', 'settings.updated': 'Settings changed', 'settings.backup': 'Backup',
  'backup.created': 'Backup', 'stock.updated': 'Stock updated', 'stock.decreased': 'Stock decreased',
  'stock.take': 'Stock-take', 'stock.transfer': 'Stock transfer', 'purchase.receive': 'Stock received',
  'branch.create': 'Branch created', 'admission.admit': 'Admitted', 'admission.discharge': 'Discharged',
  'controlled.receive': 'Controlled drug received', 'controlled.dispense': 'Controlled drug dispensed',
  'controlled.waste': 'Controlled drug wasted', 'controlled.adjust': 'Controlled drug adjusted',
}
const DEPTS = { surgery: 'Surgery', dental: 'Dental', radiology: 'Radiology', laboratory: 'Laboratory', internal: 'Internal medicine', petshop: 'Pet shop' }

export function actionLabel(action, t) {
  if (!action) return '—'
  if (ACTIONS[action]) return t(ACTIONS[action])
  const [area, verb] = action.split('.')
  if (DEPTS[area]) return `${t(DEPTS[area])} · ${t(verb === 'save' ? 'Saved' : verb || '')}`
  return t(action)
}

// Fixed sentences with a value in them; everything else falls back to
// translating the part before " — " (the rest is a name or number).
const PATTERNS = [
  [/^Invoice (\S+) marked as (\w+)$/, (m, t) => t('Invoice {n} marked as {s}', { n: m[1], s: t(m[2]) })],
  [/^Invoice (\S+) created \((\w+)\)$/, (m, t) => t('Invoice {n} created ({s})', { n: m[1], s: t(m[2]) })],
  [/^Low-stock threshold changed to (\d+)$/, (m, t) => t('Low-stock threshold changed to {n}', { n: m[1] })],
  [/^Payment #(\d+) voided \(([\d,]+)\)$/, (m, t) => t('Payment #{n} voided ({a})', { n: m[1], a: m[2] })],
  [/^Day (\S+) closed — cash difference (-?[\d,]+)$/, (m, t) => t('Day {d} closed — cash difference {a}', { d: m[1], a: m[2] })],
  [/^Day (\S+) reopened$/, (m, t) => t('Day {d} reopened', { d: m[1] })],
  [/^(.+) discharged$/, (m, t) => t('{name} discharged', { name: m[1] })],
  [/^Database backup exported \((.+)\)$/, (m, t) => t('Database backup exported ({name})', { name: m[1] })],
]

export function messageText(msg, t) {
  if (!msg) return '—'
  if (hasTranslation(msg)) return t(msg)
  for (const [re, fn] of PATTERNS) {
    const m = msg.match(re)
    if (m) return fn(m, t)
  }
  const i = msg.indexOf(' — ')
  if (i > 0) return `${t(msg.slice(0, i))} — ${msg.slice(i + 3)}`
  return t(msg)
}
