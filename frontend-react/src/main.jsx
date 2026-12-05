import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/inter'
import '@fontsource-variable/vazirmatn'
import './styles/tokens.css'
import { PrefsProvider } from './lib/prefs.jsx'
import { CrumbProvider } from './shell/crumbs.jsx'
import { CurrentUserProvider } from './lib/user.jsx'
import { BranchProvider } from './lib/branch.jsx'
import { auth } from './lib/api.js'
import App from './App.jsx'
import Login from './pages/Login.jsx'

function Root() {
  const [authed, setAuthed] = useState(() => !!auth.get())
  useEffect(() => {
    const onUnauth = () => setAuthed(false)
    window.addEventListener('pawmed:unauthorized', onUnauth)
    return () => window.removeEventListener('pawmed:unauthorized', onUnauth)
  }, [])
  return (
    <PrefsProvider>
      {authed ? (
        <BrowserRouter>
          <CurrentUserProvider>
            <BranchProvider>
              <CrumbProvider>
                <App />
              </CrumbProvider>
            </BranchProvider>
          </CurrentUserProvider>
        </BrowserRouter>
      ) : (
        <Login onSuccess={() => setAuthed(true)} />
      )}
    </PrefsProvider>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
