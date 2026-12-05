import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Command, CircleHelp, GraduationCap, Menu, Moon, Settings, Sun, LogOut, X } from 'lucide-react'
import { api, auth } from '../lib/api.js'
import { usePrefs } from '../lib/prefs.jsx'
import { useGlobalShortcuts } from '../lib/shortcuts.js'
import { useCurrentUser, ROLE_LABEL } from '../lib/user.jsx'
import { BrandMark } from '../components/icons.jsx'
import { Breadcrumb } from '../components/Navigation.jsx'
import { Notice, Tooltip } from '../components/Feedback.jsx'
import { CommandPalette, ShortcutsOverlay } from './CommandPalette.jsx'
import { useCrumbs } from './crumbs.jsx'
import { NAV } from './nav.js'
import { useBranches } from '../lib/branch.jsx'
import { useRouteTour, useTour } from '../lib/tour.jsx'
import { TourOverlay } from '../components/TourOverlay.jsx'
import { Select } from '../components/Field.jsx'
import { MapPin, RefreshCw } from 'lucide-react'

export const APP_NAME = 'PawMed'

function useServiceStatus() {
  const [ok, setOk] = useState(true)
  useEffect(() => {
    let alive = true
    const check = () => api.get('/health').then(() => alive && setOk(true)).catch(() => alive && setOk(false))
    check()
    const t = setInterval(check, 20000)
    window.addEventListener('online', check)
    window.addEventListener('offline', check)
    return () => {
      alive = false
      clearInterval(t)
      window.removeEventListener('online', check)
      window.removeEventListener('offline', check)
    }
  }, [])
  return ok
}

/** Polls the online-sync status (silently; errors just hide the banner). */
function useSyncStatus() {
  const [status, setStatus] = useState(null)
  const load = useCallback(() => api.get('/sync/status').then(setStatus).catch(() => {}), [])
  useEffect(() => {
    load()
    const t = setInterval(load, 5 * 60 * 1000)
    return () => clearInterval(t)
  }, [load])
  return [status, load]
}

/** Top-of-page warning when the desktop (or a desktop, seen from the website) hasn't synced for too long. */
function SyncBanner() {
  const [s, reload] = useSyncStatus()
  const { t, digits } = usePrefs()
  const [busy, setBusy] = useState(false)
  if (!s) return null
  const n = (d) => digits(Math.floor(d || 0))

  async function syncNow() {
    setBusy(true)
    try { await api.post('/sync/now') } catch { /* the status below carries the error */ }
    await reload(); setBusy(false)
  }

  if (s.mode === 'local') {
    if (!s.stale) return null
    return (
      <Notice tone="warn" className="mb-3 py-2.5"
        action={<div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <button type="button" onClick={syncNow} disabled={busy} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-action-soft px-3 text-sm font-medium text-action-ink disabled:opacity-50">
            <RefreshCw size={14} className={busy ? 'spin' : ''} aria-hidden /> {busy ? t('Syncing…') : t('Sync now')}
          </button>
          <Link to="/settings" className="inline-flex h-8 items-center rounded-full px-2 text-sm text-ink-600 hover:text-ink-900">{t('Settings')}</Link>
        </div>}>
        {t('Not synced with the website for {n} days — connect to the internet and press Sync now.', { n: n(s.daysSinceSync) })}
      </Notice>
    )
  }
  const stale = (s.devices || []).filter((d) => d.stale)
  if (!stale.length) return null
  return (
    <div className="mb-3 grid gap-2">
      {stale.map((d) => (
        <Notice key={d.id} tone="warn" className="py-2.5">
          {t("{name} last synced {n} days ago — work done there since isn't here yet.", { name: d.name, n: n(d.daysSinceSync) })}
        </Notice>
      ))}
    </div>
  )
}
function Clock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15000)
    return () => clearInterval(t)
  }, [])
  return (
    <span className="glass hidden h-10 shrink-0 items-center rounded-full! px-4 text-card font-semibold text-ink-900 tnum min-[1440px]:inline-flex" aria-label="Current time">
      {now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
    </span>
  )
}

function NavItem({ item, onNavigate, layout = 'rail' }) {
  const Icon = item.icon
  const { t } = usePrefs()
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      title={t(item.label)}
      className={({ isActive }) => [
        'relative flex items-center rounded-[16px] transition-colors duration-150',
        layout === 'rail' ? 'h-[54px] w-full flex-col justify-center gap-1 px-0.5' : 'h-11 gap-3 px-3',
        isActive ? 'bg-action-soft text-action-ink' : 'text-ink-450 hover:bg-hover hover:text-ink-900',
      ].join(' ')}
    >
      {({ isActive }) => (
        <>
          {isActive && <span className="absolute start-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-e-full bg-action-ink" aria-hidden />}
          <Icon size={layout === 'rail' ? 19 : 18} className="shrink-0" />
          <span className={layout === 'rail'
            ? 'line-clamp-2 w-full text-center text-[10px] font-medium leading-[1.12] tracking-[-0.01em]'
            : 'text-base font-medium'}>{t(item.label)}</span>
        </>
      )}
    </NavLink>
  )
}

/** Calendar + language pill toggles (top bar on wider screens, drawer on phones). */
function PrefToggles({ className = '' }) {
  const { calendar, setCalendar, lang, setLang, t } = usePrefs()
  const pill = (active) => `h-8 rounded-full px-3 text-sm font-medium transition-colors ${active ? 'bg-action text-on-action' : 'text-ink-600 hover:text-ink-900'}`
  return (
    <>
      <div className={`glass h-10 shrink-0 items-center gap-0.5 rounded-full! p-1 ${className}`} role="radiogroup" aria-label={t('Calendar')}>
        {[['jalali', 'Solar'], ['gregorian', 'Gregorian']].map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={calendar === v} onClick={() => setCalendar(v)} className={pill(calendar === v)}>
            {t(l)}
          </button>
        ))}
      </div>
      <div className={`glass h-10 shrink-0 items-center gap-0.5 rounded-full! p-1 ${className}`} role="radiogroup" aria-label={t('Language')}>
        {[['en', 'EN'], ['fa', 'فا']].map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={lang === v} onClick={() => setLang(v)} className={pill(lang === v)}>
            {l}
          </button>
        ))}
      </div>
    </>
  )
}

/** Working-branch picker — only rendered when the clinic has more than one active branch. */
function BranchSwitcher({ className = '' }) {
  const { multi, active, current, setCurrent } = useBranches()
  const { t } = usePrefs()
  if (!multi) return null
  return (
    <div className={`relative shrink-0 items-center ${className}`}>
      <MapPin size={15} className="pointer-events-none absolute start-3 top-1/2 z-10 -translate-y-1/2 text-action-ink" aria-hidden />
      <Select aria-label={t('Working branch')} value={current} onChange={(e) => { setCurrent(e.target.value); window.location.reload() }}
        className="glass h-10! w-auto! max-w-[180px] rounded-full! ps-8 text-sm font-medium">
        {active.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
      </Select>
    </div>
  )
}

/** Phones/tablets hide the breadcrumb, so detail pages get a back link to their parent. */
function MobileBack({ crumbs }) {
  const { t, dir } = usePrefs()
  if (crumbs.length < 3) return null
  const parent = [...crumbs.slice(0, -1)].reverse().find((c) => c.to)
  // Top-level pages only have Dashboard above them; the drawer covers that.
  if (!parent || parent.to === '/') return null
  const Arrow = dir === 'rtl' ? ArrowRight : ArrowLeft
  return (
    <Link to={parent.to} className="-mt-1 mb-3 inline-flex h-9 items-center gap-1.5 rounded-full pe-3 text-sm font-medium text-ink-450 hover:text-ink-900 xl:hidden">
      <Arrow size={16} aria-hidden /> {t(parent.label)}
    </Link>
  )
}

function signOut() {
  auth.clear()
  window.dispatchEvent(new Event('pawmed:unauthorized'))
}

export function AppShell({ children }) {
  const [palette, setPalette] = useState(false)
  const [help, setHelp] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const { theme, toggleTheme, t, dir } = usePrefs()
  const { isAdmin, displayName, role } = useCurrentUser()
  const ok = useServiceStatus()
  const crumbs = useCrumbs()
  const location = useLocation()
  const nav = NAV.map((g) => ({ ...g, items: g.items.filter((it) => !it.adminOnly || isAdmin) }))
  const tour = useTour()
  const pageTour = useRouteTour(location.pathname)

  const openPalette = useCallback(() => setPalette(true), [])
  const openHelp = useCallback(() => setHelp(true), [])
  const navigate = useNavigate()
  useGlobalShortcuts({ openPalette, openHelp, navigate })
  useEffect(() => { setDrawer(false) }, [location.pathname])
  useEffect(() => {
    if (!drawer) return
    const onKey = (e) => { if (e.key === 'Escape') setDrawer(false) }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [drawer])

  return (
    <div className="relative min-h-screen">
      <div className="ambient" aria-hidden />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[100] focus:rounded-control focus:bg-action focus:px-3 focus:py-2 focus:text-on-action">
        {t('Skip to content')}
      </a>

      {/* ── Top bar: floating pills ───────────────────────────────────── */}
      {/* Soft frosted band so scrolled content never collides with the pills. */}
      <div className="topbar-scrim pointer-events-none fixed inset-x-0 top-0 z-30 h-[calc(84px+env(safe-area-inset-top))]" aria-hidden />
      <header className="fixed inset-x-0 top-0 z-40 flex h-[calc(72px+env(safe-area-inset-top))] items-center gap-2 px-3 pt-[env(safe-area-inset-top)] sm:gap-2.5 sm:px-4">
        <button type="button" onClick={() => setDrawer(true)} aria-label={t('Open menu')} aria-expanded={drawer} data-tour="menu"
          className="glass inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full! text-ink-600 min-[900px]:hidden">
          <Menu size={18} />
        </button>
        <NavLink to="/" className="glass flex h-12 shrink-0 items-center gap-2.5 rounded-full! p-1.5 lg:pe-4" aria-label={APP_NAME}>
          <BrandMark size={34} />
          <span className="hidden leading-tight lg:block">
            <span className="block text-card font-semibold text-ink-900">{APP_NAME}</span>
            <span className="block text-micro text-ink-450">{t('Veterinary clinic')}</span>
          </span>
        </NavLink>

        {crumbs.length > 1 && (
          <div className="glass hidden h-10 min-w-0 max-w-[400px] items-center rounded-full! px-4 xl:flex"><Breadcrumb items={crumbs} /></div>
        )}

        <div className="flex-1" />

        <BranchSwitcher className="hidden md:flex" />
        <div data-tour="prefs" className="hidden shrink-0 items-center gap-2 sm:gap-2.5 md:flex"><PrefToggles className="flex" /></div>
        <Clock />
        <button type="button" onClick={openPalette} data-tour="search"
          className="glass hidden h-10 shrink-0 items-center gap-2 rounded-full! px-3.5 text-sm text-ink-450 hover:text-ink-900 lg:inline-flex" aria-label="Search (Ctrl+K)">
          <Command size={15} /> <span>{t('Search')}</span>
          <kbd className="hidden rounded border border-line-strong px-1 text-micro xl:inline">Ctrl K</kbd>
        </button>
        <Tooltip label={theme === 'light' ? t('Dark theme') : t('Light theme')} side="bottom">
          <button type="button" onClick={toggleTheme} aria-label={t('Toggle theme')} data-tour="theme"
            className="glass inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full! text-ink-600 hover:text-ink-900">
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>
        </Tooltip>
        <Tooltip label={t('Page tutorial')} side="bottom">
          <button type="button" onClick={() => tour.start(pageTour || 'dashboard')} aria-label={t('Page tutorial')} data-tour="tour"
            className="glass inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full! text-ink-600 hover:text-ink-900"><GraduationCap size={18} /></button>
        </Tooltip>
        <Tooltip label={t('Keyboard shortcuts')} side="bottom">
          <button type="button" onClick={openHelp} aria-label={t('Keyboard shortcuts')}
            className="glass hidden h-10 w-10 shrink-0 items-center justify-center rounded-full! text-ink-600 hover:text-ink-900 lg:inline-flex"><CircleHelp size={18} /></button>
        </Tooltip>
        <Tooltip label={t('Settings')} side="bottom">
          <NavLink to="/settings" aria-label={t('Settings')} data-tour="settings"
            className={({ isActive }) => `glass inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full! ${isActive ? 'text-action-ink' : 'text-ink-600 hover:text-ink-900'}`}>
            <Settings size={18} />
          </NavLink>
        </Tooltip>
        {displayName && (
          <span className="glass hidden h-10 shrink-0 items-center gap-2 rounded-full! p-1.5 lg:inline-flex xl:ps-3" aria-label={t('Signed in')} title={displayName}>
            <span className="hidden leading-tight xl:block">
              <span className="block text-sm font-medium text-ink-900">{displayName}</span>
              {role && <span className="block text-micro text-ink-450">{t(ROLE_LABEL[role] || role)}</span>}
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-action-soft text-caption font-semibold text-action-ink" aria-hidden>
              {displayName.trim().charAt(0).toUpperCase()}
            </span>
          </span>
        )}
        <Tooltip label={t('Sign out')} side="bottom">
          <button type="button" onClick={signOut} aria-label={t('Sign out')}
            className="glass inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full! text-ink-600 hover:text-ink-900"><LogOut size={18} /></button>
        </Tooltip>
      </header>

      {/* ── Icon rail (grouped, scrollable) ───────────────────────────── */}
      <nav aria-label="Main" data-tour="nav" className="rail-scroll glass fixed bottom-4 start-4 top-[88px] z-30 hidden w-[88px] flex-col items-stretch gap-0.5 overflow-y-auto rounded-[26px]! px-1.5 py-2.5 min-[900px]:flex">
        {nav.map((grp, gi) => (
          <div key={grp.group} className="flex w-full flex-col items-stretch gap-0.5">
            {gi > 0 && <span className="mx-auto my-1 h-px w-8 bg-line" aria-hidden />}
            {grp.items.map((item) => <NavItem key={item.to} item={item} />)}
          </div>
        ))}
        <span className="mx-auto my-1 h-px w-8 bg-line" aria-hidden />
        <Tooltip label={ok ? t('Service online') : t('Service offline')} side={dir === 'rtl' ? 'left' : 'right'}>
          <span className={`flex h-8 w-full flex-col items-center justify-center gap-0.5 text-[10px] ${ok ? 'text-ink-300' : 'font-medium text-sev-severe'}`} role="status">
            <span className={`rounded-full ${ok ? 'h-1.5 w-1.5 bg-ink-300' : 'h-2.5 w-2.5 bg-sev-severe animate-pulse'}`} aria-hidden />
            {ok ? t('Online') : t('Offline')}
          </span>
        </Tooltip>
      </nav>

      {/* ── Drawer (< 900px) ──────────────────────────────────────────── */}
      {drawer && (
        <div className="fixed inset-0 z-[70] min-[900px]:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} aria-hidden />
          <div role="dialog" aria-modal="true" aria-label={t('Menu')} className="glass-float anim-toast absolute inset-x-3 top-[calc(12px+env(safe-area-inset-top))] max-h-[calc(100dvh-24px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain rounded-panel p-3">
            <div className="mb-2 flex items-center justify-between px-2">
              <span className="text-card font-semibold text-ink-900">{APP_NAME}</span>
              <button type="button" onClick={() => setDrawer(false)} aria-label={t('Close menu')} className="flex h-11 w-11 items-center justify-center rounded-full text-ink-450 hover:bg-hover"><X size={18} /></button>
            </div>
            <button type="button" onClick={() => { setDrawer(false); openPalette() }}
              className="flex h-11 w-full items-center gap-3 rounded-[16px] px-3 text-start text-base font-medium text-ink-600 hover:bg-hover">
              <Command size={18} aria-hidden />{t('Search')}
            </button>
            {nav.map((grp) => (
              <div key={grp.group} className="mb-1">
                <div className="px-3 pb-1 pt-2 text-micro font-medium uppercase tracking-wide text-ink-300">{t(grp.group)}</div>
                {grp.items.map((item) => <NavItem key={item.to} item={item} layout="list" onNavigate={() => setDrawer(false)} />)}
              </div>
            ))}
            <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-line px-2 pt-3 md:hidden">
              <BranchSwitcher className="flex" />
              <PrefToggles className="flex" />
            </div>
            {displayName && (
              <div className="mt-3 flex items-center gap-2.5 border-t border-line px-3 pt-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-action-soft text-caption font-semibold text-action-ink" aria-hidden>
                  {displayName.trim().charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-sm font-medium text-ink-900">{displayName}</span>
                  {role && <span className="block text-micro text-ink-450">{t(ROLE_LABEL[role] || role)}</span>}
                </span>
                <button type="button" onClick={signOut} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm text-ink-600 hover:bg-hover hover:text-ink-900">
                  <LogOut size={16} aria-hidden /> {t('Sign out')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <main id="main" className="app-main relative z-10 pb-[max(4rem,env(safe-area-inset-bottom))] pt-[calc(84px+env(safe-area-inset-top))] sm:pt-[calc(88px+env(safe-area-inset-top))]">
        <div className="mx-auto max-w-[1320px]">
          {!ok && <Notice tone="warn" className="mb-3 min-[900px]:hidden">{t('Cannot reach PawMed. Reconnect to the clinic Wi-Fi or the website to continue.')}</Notice>}
          <SyncBanner /><MobileBack crumbs={crumbs} />{children}
        </div>
      </main>

      <CommandPalette open={palette} onClose={() => setPalette(false)} />
      <ShortcutsOverlay open={help} onClose={() => setHelp(false)} />
      <TourOverlay />
    </div>
  )
}
