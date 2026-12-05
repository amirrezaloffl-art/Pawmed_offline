import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadPyodide } from 'pyodide'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const dist = resolve(process.argv[2] || join(here, '../dist'))
const browser = join(dist, 'browser')
const runtime = join(browser, 'python')
const sourceRuntime = dirname(fileURLToPath(import.meta.resolve('pyodide')))
const manifestPath = join(dist, 'app.webmanifest')
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
await mkdir(runtime, { recursive: true })

for (const file of ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'pyodide-lock.json']) {
  await copyFile(join(sourceRuntime, file), join(runtime, file))
}
await copyFile(join(sourceRuntime, 'python_stdlib.zip'), join(runtime, 'stdlib.pawmed-runtime'))

// Use the pinned distribution's wheel paths. The optional cache accelerates local builds.
const inputCache = process.env.PAWMED_PREVIEW_PACKAGE_CACHE
const lock = JSON.parse(await readFile(join(runtime, 'pyodide-lock.json'), 'utf8'))
if (inputCache) {
  for (const [name, entry] of Object.entries(lock.packages)) {
    if (!entry.file_name || !entry.sha256) continue
    const bytes = await readFile(join(inputCache, entry.file_name)).catch(error => {
      if (error.code !== 'ENOENT') throw error
    })
    if (!bytes) continue
    if (createHash('sha256').update(bytes).digest('hex') !== entry.sha256) throw new Error(`Invalid cached wheel: ${name}`)
    await writeFile(join(runtime, entry.file_name), bytes)
  }
}
const py = await loadPyodide({ packageCacheDir: runtime })
await py.loadPackage(['fastapi', 'sqlalchemy', 'httpx', 'six', 'micropip'])
await py.runPythonAsync(`
import json
import pathlib
import sysconfig
import micropip

await micropip.install([
    "passlib==1.7.4", "python-jose==3.5.0", "python-dotenv==1.2.1",
    "python-multipart==0.0.34", "ecdsa==0.19.1", "rsa==4.9.1", "pyasn1==0.6.1",
])
pure = pathlib.Path(sysconfig.get_paths()["purelib"])
files = {}
for package in ["passlib", "jose", "dotenv", "python_multipart", "multipart", "pyasn1", "rsa", "ecdsa"]:
    for file in (pure / package).rglob("*.py"):
        files[file.relative_to(pure).as_posix()] = file.read_text(encoding="utf-8-sig")
pathlib.Path("/libraries.json").write_text(json.dumps(files), encoding="utf-8")
`)
await writeFile(join(browser, 'libraries.json'), py.FS.readFile('/libraries.json'))
const sources = {}
for (const folder of ['backend', 'backend/routers']) {
  const files = await readdir(join(root, folder), { withFileTypes: true })
  for (const file of files) {
    if (file.isFile() && file.name.endsWith('.py')) {
      sources[`/pawmed/${folder}/${file.name}`] = await readFile(join(root, folder, file.name), 'utf8')
    }
  }
}
await writeFile(join(browser, 'backend.json'), JSON.stringify(sources))
for (const file of ['runtime.py', 'worker.mjs']) await copyFile(join(here, file), join(browser, file))

const standalone = {
  ...manifest, id: './', start_url: './', scope: './',
  icons: manifest.icons.map(icon => ({ ...icon, src: './' + icon.src.replace(/^\//, '') })),
}
await writeFile(manifestPath, JSON.stringify(standalone, null, 2))
const assets = (await readdir(dist, { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile() && entry.name !== 'sw.js')
  .map(entry => relative(dist, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
  .sort()
const template = await readFile(join(here, 'service-worker.js'), 'utf8')
const hash = createHash('sha256').update(template)
for (const asset of assets) hash.update(asset).update(await readFile(join(dist, asset)))
const worker = template
  .replace('__BUILD_ID__', hash.digest('hex').slice(0, 16))
  .replace('/* ASSETS */ []', JSON.stringify(assets))
await writeFile(join(dist, 'sw.js'), worker)
