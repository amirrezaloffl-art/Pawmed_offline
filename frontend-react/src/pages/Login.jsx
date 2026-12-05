import { useEffect, useState } from 'react'
import { LogIn } from 'lucide-react'
import { api, auth, clinicStore } from '../lib/api.js'
import { isBrowserPreview, setupBrowser } from '../lib/browserRuntime.js'
import { usePrefs } from '../lib/prefs.jsx'
import { BrandMark } from '../components/icons.jsx'
import { Button } from '../components/Button.jsx'

export default function Login({ onSuccess, setupLocal, onSetup }) {
  const { t } = usePrefs()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  // On the website each clinic signs in with its clinic code.
  const [cloud, setCloud] = useState(false)
  const [clinic, setClinic] = useState(() => clinicStore.get())
  useEffect(() => {
    if (setupLocal) return
    api.get('/health').then((h) => setCloud(h?.mode === 'cloud')).catch(() => {})
  }, [setupLocal])

  async function submit(e) {
    e.preventDefault()
    setBusy(true); setErr('')
    try {
      if (setupLocal) {
        await setupBrowser(username.trim(), password)
        onSetup()
      }
      if (cloud) clinicStore.set(clinic.trim().toLowerCase())
      const res = await api.post('/auth/login', { username: setupLocal ? username.trim() : username, password })
      if (!res || !res.token) throw new Error('No token returned')
      auth.set(res.token)
      onSuccess?.()
    } catch (e2) {
      setErr(e2.message || 'Sign in failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4">
      <div className="ambient" aria-hidden />
      <form onSubmit={submit} className="glass-panel anim-modal relative z-10 w-full max-w-sm p-6 sm:p-7">
        <div className="mb-5 flex items-center gap-3">
          <BrandMark size={40} />
          <div>
            <div className="text-section font-semibold text-ink-900">PawMed</div>
            <div className="text-caption text-ink-450">{t('Veterinary clinic')}</div>
          </div>
        </div>
        {isBrowserPreview && <p className="mb-4 text-sm text-ink-450">
          {t('Offline preview. Use sample data only.')}
          {setupLocal && <span className="mt-1 block">{t('Create a local test account with at least 12 password characters.')}</span>}
        </p>}
        {cloud && (
          <label className="mb-3 block">
            <span className="mb-1 block text-sm text-ink-600">{t('Clinic code')}</span>
            <input value={clinic} onChange={(e) => setClinic(e.target.value)} autoFocus={!clinic} autoComplete="organization" autoCapitalize="none" autoCorrect="off" spellCheck={false} required aria-label={t('Clinic code')}
              dir="ltr" className="h-11 w-full rounded-control border border-line bg-sunken px-3 text-base text-ink-900 outline-none focus:border-action" />
          </label>
        )}
        <label className="mb-3 block">
          <span className="mb-1 block text-sm text-ink-600">{t('Username')}</span>
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoFocus={!cloud || !!clinic} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required maxLength={setupLocal ? 64 : undefined} aria-label={t('Username')}
            className="h-11 w-full rounded-control border border-line bg-sunken px-3 text-base text-ink-900 outline-none focus:border-action" />
        </label>
        <label className="mb-4 block">
          <span className="mb-1 block text-sm text-ink-600">{t('Password')}</span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={setupLocal ? 'new-password' : 'current-password'} required minLength={setupLocal ? 12 : undefined} aria-label={t('Password')}
            className="h-11 w-full rounded-control border border-line bg-sunken px-3 text-base text-ink-900 outline-none focus:border-action" />
        </label>
        {err && <div role="alert" className="mb-3 rounded-control px-3 py-2 text-sm" style={{ background: 'var(--danger-bg)', color: 'var(--sev-severe)' }}>{t(err)}</div>}
        <Button as="button" type="submit" icon={LogIn} disabled={busy} className="w-full">
          {busy ? t('Signing in…') : t(setupLocal ? 'Create test account' : 'Sign in')}
        </Button>
      </form>
    </div>
  )
}
