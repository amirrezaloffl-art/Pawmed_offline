import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { formatDate, otherCalendar } from './date.js'
import { translate, plural as pluralize, toFaDigits, setLangSingleton } from './i18n.js'

// Per-browser UI preferences: theme (vision/light), calendar (jalali/gregorian)
// and language (en/fa). Persian switches the document to RTL + Vazirmatn.
const PrefsCtx = createContext(null)

function read(key, allowed, fallback) {
  try {
    const v = localStorage.getItem(key)
    return allowed.includes(v) ? v : fallback
  } catch { return fallback }
}

export function PrefsProvider({ children }) {
  const [theme, setTheme] = useState(() => read('pawmed.theme', ['vision', 'light'], 'vision'))
  const [calendar, setCalendar] = useState(() => read('pawmed.calendar', ['jalali', 'gregorian'], 'jalali'))
  const [lang, setLang] = useState(() => read('pawmed.lang', ['en', 'fa'], 'en'))
  // Keep the formatter singleton in sync during render (before children read it),
  // so money/species/number formatting never lags a render behind a language switch.
  setLangSingleton(lang)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'light' ? '#e7f0f7' : '#17191c')
    try { localStorage.setItem('pawmed.theme', theme) } catch { /* ignore */ }
  }, [theme])

  useEffect(() => {
    try { localStorage.setItem('pawmed.calendar', calendar) } catch { /* ignore */ }
  }, [calendar])

  useEffect(() => {
    setLangSingleton(lang)
    const el = document.documentElement
    el.lang = lang === 'fa' ? 'fa' : 'en'
    el.dir = lang === 'fa' ? 'rtl' : 'ltr'
    try { localStorage.setItem('pawmed.lang', lang) } catch { /* ignore */ }
  }, [lang])

  const digits = useCallback((v) => (lang === 'fa' ? toFaDigits(v) : String(v)), [lang])
  // Phone numbers always read left-to-right: wrap them in a directional isolate
  // (LRI … PDI) so RTL text around them can't reorder "+98 912 …".
  const phone = useCallback((v) => (v ? '\u2066' + (lang === 'fa' ? toFaDigits(v) : String(v)) + '\u2069' : ''), [lang])
  const fmt = useCallback((v, opts = {}) => {
    const s = formatDate(v, { calendar, ...opts })
    return lang === 'fa' ? toFaDigits(s) : s
  }, [calendar, lang])
  const fmtOther = useCallback((v, opts = {}) => {
    const s = formatDate(v, { calendar: otherCalendar(calendar), ...opts })
    return lang === 'fa' ? toFaDigits(s) : s
  }, [calendar, lang])
  const t = useCallback((key, vars) => translate(lang, key, vars), [lang])
  const plural = useCallback((n, one, many) => pluralize(lang, n, one, many), [lang])

  const value = useMemo(() => ({
    theme, setTheme,
    toggleTheme: () => setTheme((tm) => (tm === 'vision' ? 'light' : 'vision')),
    calendar, setCalendar,
    toggleCalendar: () => setCalendar((c) => otherCalendar(c)),
    lang, setLang, dir: lang === 'fa' ? 'rtl' : 'ltr',
    toggleLang: () => setLang((l) => (l === 'fa' ? 'en' : 'fa')),
    t, plural, digits, phone, fmt, fmtOther,
  }), [theme, calendar, lang, fmt, fmtOther, t, plural, digits, phone])

  return <PrefsCtx.Provider value={value}>{children}</PrefsCtx.Provider>
}

export const usePrefs = () => useContext(PrefsCtx)
