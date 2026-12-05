import { loadPyodide } from './python/pyodide.mjs'

async function load(url, responseType) {
  const response = await fetch(new URL(url, import.meta.url))
  if (!response.ok) throw new Error(`Could not load ${url}.`)
  return response[responseType]()
}

function installSources(py, files, prefix = '') {
  for (const [file, contents] of Object.entries(files)) {
    const path = prefix + file
    py.FS.mkdirTree(path.slice(0, path.lastIndexOf('/')))
    py.FS.writeFile(path, contents)
  }
}

try {
  const indexURL = new URL('./python/', import.meta.url)
  const py = await loadPyodide({
    indexURL: indexURL.href,
    stdLibURL: new URL('stdlib.pawmed-runtime', indexURL).href,
  })
  await py.loadPackage(['fastapi', 'sqlalchemy', 'httpx', 'six'])
  const [libraries, sources, runtime] = await Promise.all([
    load('libraries.json', 'json'), load('backend.json', 'json'), load('runtime.py', 'text'),
  ])
  installSources(py, libraries, '/pawmed-libs/')
  installSources(py, sources)
  py.runPython("import sys; sys.path.insert(0, '/pawmed-libs')")
  py.runPython(runtime)

  const path = new URL('../', import.meta.url).pathname.replace(/\/$/, '')
  const state = '/pawmed-pages' + path
  py.FS.mkdirTree(state)
  py.FS.mount(py.FS.filesystems.IDBFS, {}, state)
  const sync = read => new Promise((resolve, reject) => py.FS.syncfs(read, error => error ? reject(error) : resolve()))
  await sync(true)
  const initialize = py.globals.get('initialize')
  const dispatch = py.globals.get('dispatch')
  let initialized = py.FS.analyzePath(state + '/initialized').exists
  if (initialized) initialize(state)

  let pending = Promise.resolve()
  addEventListener('message', ({ data }) => {
    pending = pending.then(async () => {
      try {
        let result
        if (data.setup) {
          if (initialized) throw new Error('This device already has a test account.')
          initialize(state, data.setup.username, data.setup.password)
          await sync(false)
          initialized = true
          result = { ok: true }
        } else {
          if (!initialized) throw new Error('Create a test account first.')
          result = JSON.parse(await dispatch(JSON.stringify(data)))
          // A few GET routes initialize settings, so they also flush storage.
          await sync(false)
        }
        postMessage({ id: data.id, result })
      } catch (issue) {
        const message = issue.message.trim().split('\n').at(-1)
        postMessage({ id: data.id, error: message })
      }
    })
  })
  postMessage({ ready: true, needsSetup: !initialized })
} catch (error) {
  console.error(error)
  postMessage({ fatal: 'The offline runtime could not start.' })
}
