// Display vocabulary — sentence case throughout.
import { getLang, toFaDigits, translate } from './i18n.js'

const fa = () => getLang() === 'fa'
const dig = (s) => (fa() ? toFaDigits(s) : String(s))
const L = (key) => translate(getLang(), key)

export const SPECIES_LABEL = { dog: 'Dog', cat: 'Cat', rabbit: 'Rabbit', bird: 'Bird', horse: 'Horse', other: 'Other' }
export const SPECIES_EMOJI = { dog: '🐕', cat: '🐈', rabbit: '🐇', bird: '🐦', horse: '🐎', other: '🐾' }
export const SEX_LABEL = { M: 'Male', F: 'Female', male: 'Male', female: 'Female' }
export const BEHAVIOR_LABEL = { calm: 'Calm', normal: 'Normal', aggressive: 'Aggressive' }

export function speciesLabel(s) { return L(SPECIES_LABEL[s] || (s ? sentence(s) : '—')) }
export function sexLabel(s) { return SEX_LABEL[s] ? L(SEX_LABEL[s]) : '—' }

export function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '·'
}

export function sentence(s = '') { return String(s).replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) }

export function fmtNum(v, digits = 1) {
  if (v == null || Number.isNaN(Number(v))) return '—'
  const n = Number(v)
  return dig(Number.isInteger(n) ? String(n) : n.toFixed(digits))
}

export function fmtToman(n) {
  if (n == null || n === '') return '—'
  const s = new Intl.NumberFormat('en-US').format(Math.round(Number(n) || 0))
  return fa() ? `${toFaDigits(s)} تومان` : `${s} T`
}

export function weightText(kg) {
  const n = parseFloat(kg)
  if (!n || n <= 0) return '—'
  return `${dig(n.toFixed(1))} ${fa() ? 'کیلوگرم' : 'kg'}`
}

/** Human age from birthDateIso or manual ageYears/ageMonths. */
export function ageText(pet) {
  let y = pet.ageYears, m = pet.ageMonths
  if (pet.birthDateIso) {
    const d = new Date(pet.birthDateIso)
    if (!Number.isNaN(d.getTime())) {
      const now = new Date()
      let months = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth())
      if (now.getDate() < d.getDate()) months -= 1
      if (months < 0) months = 0
      y = Math.floor(months / 12); m = months % 12
    }
  }
  if (y == null && m == null) return '—'
  const parts = []
  if (fa()) {
    if (y) parts.push(`${toFaDigits(y)} سال`)
    if (m) parts.push(`${toFaDigits(m)} ماه`)
  } else {
    if (y) parts.push(`${y} yr${y >= 2 ? 's' : ''}`)
    if (m) parts.push(`${m} mo`)
  }
  return parts.join(' ') || '—'
}

export function ownerName(o) {
  if (!o) return ''
  return o.name || [o.firstName, o.lastName].filter(Boolean).join(' ').trim()
}
