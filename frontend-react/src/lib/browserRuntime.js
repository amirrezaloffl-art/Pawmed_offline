// The Pages build uses the same API routes in a Web Worker.
export const isBrowserPreview = import.meta.env.MODE === 'browser-preview'
const appUrl = isBrowserPreview ? new URL(import.meta.env.BASE_URL, location.href) : null
let worker
let ready
let nextId = 0
const requests = new Map()

function startWorker(resolve, reject) {
  worker = new Worker(new URL('browser/worker.mjs', appUrl), { type: 'module' })
  const fail = message => {
    const error = new Error(message)
    reject(error)
    for (const request of requests.values()) request.reject(error)
    requests.clear()
  }
  worker.onmessage = ({ data }) => {
    if (data.ready) return resolve(data)
    if (data.fatal) return fail(data.fatal)
    const request = requests.get(data.id)
    if (!request) return
    requests.delete(data.id)
    if (data.error) request.reject(new Error(data.error))
    else request.resolve(data.result)
  }
  worker.onerror = () => fail('The offline runtime could not start.')
}

export function startBrowserRuntime() {
  if (ready) return ready
  ready = new Promise((resolve, reject) => {
    if (!navigator.locks || !navigator.serviceWorker || !globalThis.indexedDB) {
      reject(new Error('Open the offline preview in a current version of Chrome or Safari.'))
      return
    }
    // Only one tab can write the in-memory SQLite database for this installation.
    navigator.locks.request(`pawmed:${appUrl.pathname}`, { ifAvailable: true }, lock => {
      if (!lock) {
        reject(new Error('PawMed is already open in another tab. Close that tab, then reload here.'))
        return
      }
      startWorker(resolve, reject)
      return new Promise(() => {})
    }).catch(reject)
  })
  return ready
}

async function call(data) {
  await startBrowserRuntime()
  const id = ++nextId
  return new Promise((resolve, reject) => {
    requests.set(id, { resolve, reject })
    worker.postMessage({ ...data, id })
  })
}

export const setupBrowser = (username, password) => call({ setup: { username, password } })

function encode(bytes) {
  const pieces = []
  for (let i = 0; i < bytes.length; i += 8192) {
    pieces.push(String.fromCharCode(...bytes.subarray(i, i + 8192)))
  }
  return btoa(pieces.join(''))
}

export async function fetchInBrowser(url, init) {
  const request = new Request(url, init)
  const target = new URL(request.url)
  const body = request.body ? encode(new Uint8Array(await request.arrayBuffer())) : null
  const result = await call({
    method: request.method, url: target.pathname + target.search,
    headers: [...request.headers], body,
  })
  const bytes = [204, 205, 304].includes(result.status) ? null
    : Uint8Array.from(atob(result.body), character => character.charCodeAt(0))
  return new Response(bytes, { status: result.status, headers: result.headers })
}

export async function prepareOfflineFiles() {
  const registration = await navigator.serviceWorker.register(new URL('sw.js', appUrl))
  if (registration.active) return
  const worker = registration.installing || registration.waiting
  if (!worker) return navigator.serviceWorker.ready
  await new Promise((resolve, reject) => {
    function check() {
      if (worker.state === 'activated') resolve()
      if (worker.state === 'redundant') reject(new Error('Could not save the offline files. Reload while connected.'))
    }
    worker.addEventListener('statechange', check)
    check()
  })
}
