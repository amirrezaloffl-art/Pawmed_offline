// Quick-text snippets: type ";shortcut" followed by a space in any text area and
// it expands to the snippet body. Templates are cached per session and refreshed
// whenever the Templates page saves.
import { api } from '../../lib/api.js'

let cache = null
let pending = null
const listeners = new Set()

export function loadTemplates(force = false) {
  if (cache && !force) return Promise.resolve(cache)
  if (pending && !force) return pending
  pending = api.get('/templates')
    .then((rows) => { cache = rows || []; listeners.forEach((fn) => fn(cache)); return cache })
    .catch(() => { cache = cache || []; return cache })
    .finally(() => { pending = null })
  return pending
}

export function onTemplates(fn) { listeners.add(fn); return () => listeners.delete(fn) }
export const cachedTemplates = () => cache || []

/**
 * If the text just before the caret is ";shortcut" + space/newline, return the
 * expanded text and new caret position; otherwise null.
 */
export function expandAt(text, caret) {
  if (!cache || !cache.length) return null
  const before = text.slice(0, caret)
  const m = before.match(/(^|\s);([\p{L}\p{N}_-]{1,40})([ \n])$/u)
  if (!m) return null
  const sn = cache.find((x) => x.scope === 'snippet' && x.shortcut && x.shortcut.replace(/^;/, '').toLowerCase() === m[2].toLowerCase())
  if (!sn) return null
  const start = caret - m[2].length - 2 // ";" + shortcut + trailing space
  const body = sn.body || ''
  const next = text.slice(0, start) + body + text.slice(caret)
  return { text: next, caret: start + body.length }
}
