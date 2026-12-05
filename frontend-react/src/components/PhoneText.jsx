import { usePrefs } from '../lib/prefs.jsx'

/** A phone number shown left-to-right (also inside Persian text), with Persian digits in فا. */
export function PhoneText({ value, className = '', style }) {
  const { digits } = usePrefs()
  if (!value) return null
  return <bdi dir="ltr" className={`tnum ${className}`} style={style}>{digits(value)}</bdi>
}
