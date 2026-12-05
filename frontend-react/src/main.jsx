import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import '@fontsource-variable/inter'
import '@fontsource-variable/vazirmatn'
import './styles/tokens.css'
import { PrefsProvider, usePrefs } from './lib/prefs.jsx'
import { CrumbProvider } from './shell/crumbs.jsx'
import { CurrentUserProvider } from './lib/user.jsx'
import { BranchProvider } from './lib/branch.jsx'
import { auth } from './lib/api.js'
import { isBrowserPreview, prepareOfflineFiles, startBrowserRuntime } from './lib/browserRuntime.js'
import App from './App.jsx'
import Login from './pages/Login.jsx'

function Root() {
  const { t } = usePrefs()
  const [authed, setAuthed] = useState(() => !!auth.get())
  const [runtime, setRuntime] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const onUnauth = () => setAuthed(false)
    window.addEventListener('pawmed:unauthorized', onUnauth)
    return () => window.removeEventListener('pawmed:unauthorized', onUnauth)
  }, [])
  useEffect(() => {
    if (!isBrowserPreview) return
    let active = true
    Promise.all([startBrowserRuntime(), prepareOfflineFiles()]).then(([info]) => {
      if (active) setRuntime(info)
    }).catch(issue => { if (active) setError(issue.message) })
    return () => { active = false }
  }, [])

  if (isBrowserPreview && !runtime) {
    return (
      <main className="mx-auto max-w-lg px-4 py-12">
        <div className="glass-panel p-6" role={error ? 'alert' : 'status'}>
          <h1 className="text-section font-semibold">PawMed</h1>
          <p className="mt-2">{t(error || 'Preparing PawMed for offline use…')}</p>
        </div>
      </main>
    )
  }
  const Router = isBrowserPreview ? HashRouter : BrowserRouter
  return (
    authed && !runtime?.needsSetup ? (
        <Router>
          <CurrentUserProvider>
            <BranchProvider>
              <CrumbProvider>
                <App />
              </CrumbProvider>
            </BranchProvider>
          </CurrentUserProvider>
        </Router>
    ) : (
      <Login setupLocal={runtime?.needsSetup}
        onSetup={() => setRuntime(info => ({ ...info, needsSetup: false }))}
        onSuccess={() => setAuthed(true)} />
    )
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <PrefsProvider><Root /></PrefsProvider>
  </StrictMode>,
)
