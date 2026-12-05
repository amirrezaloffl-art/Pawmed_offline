// The one place the API is reached. Same-origin `/api` (Vite proxies to FastAPI
// in dev). Auth: PawMed's Bearer token stored in localStorage['pawmed_token'].
import { getLang, translate } from './i18n.js'
import { fetchInBrowser, isBrowserPreview } from './browserRuntime.js'

export const API_BASE = import.meta.env.VITE_API_BASE || '/api'
const TOKEN_KEY = isBrowserPreview ? `pawmed.browser.token:${import.meta.env.BASE_URL}` : 'pawmed_token'

export const auth = {
  get: () => { try { return localStorage.getItem(TOKEN_KEY) || '' } catch { return '' } },
  set: (t) => { try { localStorage.setItem(TOKEN_KEY, t) } catch { /* private mode */ } },
  clear: () => { try { localStorage.removeItem(TOKEN_KEY) } catch { /* ignore */ } },
}

// The device's working branch (multi-branch clinics), sent as X-Branch.
const BRANCH_KEY = isBrowserPreview ? `pawmed.browser.branch:${import.meta.env.BASE_URL}` : 'pawmed.branch'
export const branchStore = {
  get: () => { try { return localStorage.getItem(BRANCH_KEY) || '' } catch { return '' } },
  set: (v) => { try { if (v) localStorage.setItem(BRANCH_KEY, v); else localStorage.removeItem(BRANCH_KEY) } catch { /* ignore */ } },
}

// Website only: the clinic code typed at sign-in, sent as X-Clinic (the token carries it after that).
const CLINIC_KEY = 'pawmed.clinic'
export const clinicStore = {
  get: () => { try { return localStorage.getItem(CLINIC_KEY) || '' } catch { return '' } },
  set: (v) => { try { if (v) localStorage.setItem(CLINIC_KEY, v); else localStorage.removeItem(CLINIC_KEY) } catch { /* ignore */ } },
}

export class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status }
}

async function req(path, { method = 'GET', body, headers = {}, signal, raw = false } = {}) {
  const token = auth.get()
  const opts = { method, headers: { ...headers }, signal }
  if (token) opts.headers.Authorization = 'Bearer ' + token
  const branch = branchStore.get()
  if (branch) opts.headers['X-Branch'] = branch
  const clinic = clinicStore.get()
  if (clinic) opts.headers['X-Clinic'] = clinic
  if (body instanceof FormData) {
    opts.body = body
  } else if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json'
    opts.body = JSON.stringify(body)
  }
  const transport = isBrowserPreview ? fetchInBrowser : fetch
  const res = await transport(API_BASE + path, opts)
  if (res.status === 401 && path !== '/auth/login') {
    auth.clear()
    window.dispatchEvent(new Event('pawmed:unauthorized'))
    throw new ApiError('Session expired — please sign in again.', 401)
  }
  if (!res.ok) {
    let detail
    try {
      const j = await res.json()
      detail = typeof j.detail === 'string' ? j.detail
        : Array.isArray(j.detail) ? j.detail.map((d) => d.msg).join('; ') : undefined
    } catch { /* non-JSON error body */ }
    // Server messages are English keys; show them in the user's language when translated.
    throw new ApiError(detail ? translate(getLang(), detail) : `${res.status} ${res.statusText}`, res.status)
  }
  if (res.status === 204) return null
  if (raw) return res
  const ct = res.headers.get('content-type') || ''
  return ct.includes('application/json') ? res.json() : res
}

export const api = {
  get: (p, opts) => req(p, opts),
  file: (p) => req(p, { raw: true }),
  post: (p, body) => req(p, { method: 'POST', body }),
  put: (p, body) => req(p, { method: 'PUT', body }),
  patch: (p, body) => req(p, { method: 'PATCH', body }),
  del: (p) => req(p, { method: 'DELETE' }),
  url: (p) => (p?.startsWith('/api') ? p : API_BASE + p),
}
