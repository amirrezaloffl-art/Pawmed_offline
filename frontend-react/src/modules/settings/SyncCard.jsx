import { useEffect, useState } from 'react'
import { ChevronDown, ChevronRight, RefreshCw, Unplug, Link2, Trash2 } from 'lucide-react'
import { api } from '../../lib/api.js'
import { isBrowserPreview } from '../../lib/browserRuntime.js'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { useCurrentUser } from '../../lib/user.jsx'
import { Card } from '../../components/Card.jsx'
import { Button } from '../../components/Button.jsx'
import { Checkbox, Field, Input, Select } from '../../components/Field.jsx'
import { Notice, Spinner } from '../../components/Feedback.jsx'
import { DateText } from '../../components/DateText.jsx'

const INTERVALS = [5, 15, 30, 60]
const daysOf = (d) => Math.floor(d || 0)

/** Date + clock time of a sync stamp (UTC ISO with offset — DateText/Date parse it as-is). */
function Stamp({ value }) {
  const { t } = usePrefs()
  if (!value) return <span>{t('Never')}</span>
  return <span><DateText value={value} /> <DateText value={value} mode="time" /></span>
}

function Row({ label, children }) {
  const { t } = usePrefs()
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-b border-line px-3 py-2 text-sm last:border-b-0">
      <span className="text-ink-450">{t(label)}</span>
      <span className="min-w-0 break-all text-ink-900">{children}</span>
    </div>
  )
}

/** Online sync between this PC and the clinic's website account. Everyone sees status; admins manage it. */
export function SyncCard() {
  const { t } = usePrefs()
  const { isAdmin } = useCurrentUser()
  const status = useApi(isBrowserPreview ? null : '/sync/status', { interval: 30000 })
  const s = status.data

  return (
    <Card className="p-5" data-tour="settings-sync">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-caption font-medium uppercase tracking-wide text-ink-450"><RefreshCw size={15} />{t('Online sync')}</span>
      </div>
      {isBrowserPreview ? <Notice>{t('Cloud sync is not available in this test build.')}</Notice>
        : status.error && !s ? <Notice tone="error">{status.error.message}</Notice>
        : !s ? <Spinner />
        : s.mode === 'cloud' ? <CloudPanel s={s} isAdmin={isAdmin} reload={status.reload} />
        : s.linked ? <LinkedPanel s={s} isAdmin={isAdmin} reload={status.reload} />
        : <LinkForm isAdmin={isAdmin} reload={status.reload} />}
    </Card>
  )
}

/** Desktop, not yet connected: sign in to the website and link this PC. */
function LinkForm({ isAdmin, reload }) {
  const { t } = usePrefs()
  const [f, setF] = useState({ url: '', clinic: '', username: '', password: '', deviceName: 'Reception PC' })
  const [busy, setBusy] = useState(false)
  const [choice, setChoice] = useState(null) // { clinicName } once both sides already hold data
  const [err, setErr] = useState('')
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))

  async function link(strategy) {
    setBusy(true); setErr('')
    try {
      const r = await api.post('/sync/link', { ...f, url: f.url.trim(), clinic: f.clinic.trim(), username: f.username.trim(), deviceName: f.deviceName.trim() || 'Reception PC', ...(strategy ? { strategy } : {}) })
      if (r?.needsChoice) { setChoice({ clinicName: r.clinicName }); setBusy(false); return }
      setF((x) => ({ ...x, password: '' }))
      await reload()
    } catch (e) { setErr(t(e.message)); setBusy(false) }
  }
  function replaceSite() {
    if (!window.confirm(t('Replace the website\'s data with this PC\'s data? The website\'s current data is saved as a snapshot on the server first.'))) return
    link('upload')
  }

  const ready = f.url.trim() && f.clinic.trim() && f.username.trim() && f.password
  return (
    <>
      <p className="mb-3 text-sm text-ink-450">{t('Connect this PC to your clinic\'s website account. Your data is then kept in step with the website: automatically every few minutes, when you press Sync now, and when you close the app.')}</p>
      {!isAdmin ? <Notice>{t('Only an admin can connect a PC to the website')}</Notice> : choice ? (
        <div className="grid gap-3">
          <Notice tone="warn" title={t('The website already has data for this clinic')}>
            {t('Both this PC and the website ({name}) already hold data. Choose which one to keep.', { name: choice.clinicName })}
          </Notice>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-control border border-line p-3">
              <div className="mb-1 text-sm font-medium text-ink-900">{t('Keep the website\'s data')} <span className="text-caption font-normal text-action-ink">· {t('Recommended')}</span></div>
              <p className="mb-3 text-caption text-ink-450">{t('This PC downloads the website\'s data. This PC\'s current data is saved as a snapshot first.')}</p>
              <Button size="sm" icon={Link2} disabled={busy} onClick={() => link('download')}>{busy ? t('Connecting…') : t('Download website data')}</Button>
            </div>
            <div className="rounded-control border border-line p-3">
              <div className="mb-1 text-sm font-medium text-ink-900">{t('Keep this PC\'s data')}</div>
              <p className="mb-3 text-caption text-ink-450">{t('The website\'s data is replaced with this PC\'s data. The website\'s current data is saved as a snapshot on the server first.')}</p>
              <Button size="sm" variant="ghost" disabled={busy} onClick={replaceSite}>{t('Replace website data')}</Button>
            </div>
          </div>
          {!busy && <div><Button size="sm" variant="ghost" onClick={() => setChoice(null)}>Back</Button></div>}
          {busy && <Notice>{t('Linking can take a few minutes — the whole database is being transferred. Please keep the app open.')}</Notice>}
          {err && <Notice tone="error">{err}</Notice>}
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); if (ready && !busy) link() }} className="grid gap-3 sm:grid-cols-2">
          <Field label="Website address" className="sm:col-span-2"><Input value={f.url} onChange={(e) => set('url', e.target.value)} placeholder="https://pawmed.example.com" dir="ltr" inputMode="url" autoComplete="off" /></Field>
          <Field label="Clinic code"><Input value={f.clinic} onChange={(e) => set('clinic', e.target.value)} dir="ltr" autoComplete="off" /></Field>
          <Field label="This PC's name"><Input value={f.deviceName} onChange={(e) => set('deviceName', e.target.value)} /></Field>
          <Field label="Admin username"><Input value={f.username} onChange={(e) => set('username', e.target.value)} dir="ltr" autoComplete="off" /></Field>
          <Field label="Password"><Input type="password" value={f.password} onChange={(e) => set('password', e.target.value)} dir="ltr" autoComplete="off" /></Field>
          {busy && <Notice className="sm:col-span-2">{t('Connecting… this can take a few minutes if there is a lot of data. Please keep the app open.')}</Notice>}
          {err && <Notice tone="error" className="sm:col-span-2">{err}</Notice>}
          <div className="sm:col-span-2"><Button type="submit" icon={Link2} disabled={!ready || busy}>{busy ? t('Connecting…') : t('Connect')}</Button></div>
        </form>
      )}
    </>
  )
}

/** Desktop, connected: status, Sync now, options, stale threshold, conflicts. */
function LinkedPanel({ s, isAdmin, reload }) {
  const { t, digits } = usePrefs()
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState(null)

  async function syncNow() {
    setBusy('sync'); setMsg(null)
    try { await api.post('/sync/now'); await reload() }
    catch (e) { setMsg({ tone: 'error', text: t(e.message) }) } finally { setBusy('') }
  }
  async function options(patch) {
    setBusy('opt'); setMsg(null)
    try { await api.put('/sync/options', patch); await reload() }
    catch (e) { setMsg({ tone: 'error', text: t(e.message) }) } finally { setBusy('') }
  }
  async function disconnect() {
    if (!window.confirm(t('Disconnect this PC from the website? Data stays on this PC but is no longer synced.'))) return
    setBusy('disc'); setMsg(null)
    try { await api.post('/sync/disconnect'); await reload() }
    catch (e) { setMsg({ tone: 'error', text: t(e.message) }) } finally { setBusy('') }
  }

  const syncing = busy === 'sync' || s.running
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink-450">{t('Connected. Data is kept in step with the website automatically.')}</p>
        <Button size="sm" icon={RefreshCw} disabled={syncing || !!busy} onClick={syncNow}>{syncing ? t('Syncing…') : t('Sync now')}</Button>
      </div>
      {s.lastError && <Notice tone="warn" className="mb-3">{t(s.lastError)}</Notice>}
      {msg && <Notice tone={msg.tone} className="mb-3">{msg.text}</Notice>}
      <div className="mb-3 rounded-control border border-line">
        <Row label="Clinic">{s.clinicName || '—'} <span dir="ltr" className="text-ink-450">({s.clinic})</span></Row>
        <Row label="Website address"><span dir="ltr">{s.url}</span></Row>
        <Row label="This PC">{s.deviceName} · #{digits(s.deviceNo)}</Row>
        <Row label="Last successful sync"><Stamp value={s.lastSyncAt} /></Row>
        <Row label="Changes waiting to be sent">{digits(s.pending)}</Row>
      </div>
      {isAdmin && (
        <div className="mb-3 grid items-end gap-3 sm:grid-cols-2">
          <Checkbox label="Sync automatically" checked={!!s.auto} disabled={!!busy} onChange={(v) => options({ auto: v })} />
          <Field label="Sync every">
            <Select value={s.intervalMin} disabled={!!busy || !s.auto} onChange={(e) => options({ intervalMin: parseInt(e.target.value, 10) })}>
              {[...new Set([...INTERVALS, s.intervalMin])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{t('{n} minutes', { n: digits(n) })}</option>)}
            </Select>
          </Field>
        </div>
      )}
      {isAdmin && <StaleDays value={s.staleDays} onSaved={reload} />}
      {isAdmin && <Conflicts />}
      {isAdmin && (
        <div className="mt-3"><Button size="sm" variant="ghost" icon={Unplug} disabled={!!busy} onClick={disconnect}>Disconnect</Button></div>
      )}
    </>
  )
}

/** Website: the desktops linked to this clinic, with a warning on any that has gone quiet. */
function CloudPanel({ s, isAdmin, reload }) {
  const { t, digits } = usePrefs()
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')

  async function remove(d) {
    if (!window.confirm(t('Disconnect {name}? It will stop syncing until it is connected again.', { name: d.name }))) return
    setBusy(String(d.id)); setErr('')
    try { await api.del(`/sync/devices/${d.id}`); await reload() }
    catch (e) { setErr(t(e.message)) } finally { setBusy('') }
  }

  const devices = s.devices || []
  return (
    <>
      <p className="mb-3 text-sm text-ink-450">{t('Clinic PCs connected to this website keep their data in step with it.')}</p>
      {err && <Notice tone="error" className="mb-3">{err}</Notice>}
      {!devices.length ? <div className="mb-3 text-sm text-ink-450">{t('No desktop is connected yet. Install PawMed on the clinic PC and connect it from Settings → Online sync.')}</div> : (
        <ul className="mb-3 rounded-control border border-line">
          {devices.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2 text-sm last:border-b-0">
              <span className="min-w-0 flex-1">
                <span className="block text-ink-900">{d.name} <span className="text-ink-450">#{digits(d.deviceNo)}</span></span>
                <span className="block text-caption text-ink-450">
                  {t('Connected')} <DateText value={d.linkedAt} /> · {t('Last sync')}: <Stamp value={d.lastSyncAt} />
                </span>
              </span>
              {d.stale && <span className="rounded-full bg-warn-bg px-2 py-0.5 text-micro font-medium text-sev-mild">{t('Not synced for {n} days', { n: digits(daysOf(d.daysSinceSync)) })}</span>}
              {isAdmin && <Button size="sm" variant="ghost" icon={Trash2} disabled={!!busy} onClick={() => remove(d)}>Disconnect</Button>}
            </li>
          ))}
        </ul>
      )}
      {isAdmin && <StaleDays value={s.staleDays} onSaved={reload} />}
      {isAdmin && <Conflicts />}
    </>
  )
}

/** "Warn when not synced for N days" — the clinic-wide setting syncStaleDays (1..60). */
function StaleDays({ value, onSaved }) {
  const { t } = usePrefs()
  const [v, setV] = useState(String(value ?? 3))
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  useEffect(() => { setV(String(value ?? 3)) }, [value])
  const n = parseInt(v, 10)
  const valid = n >= 1 && n <= 60

  async function save() {
    setBusy(true); setMsg(null)
    try { await api.put('/settings', { syncStaleDays: n }); setMsg({ tone: 'info', text: t('Saved') }); await onSaved() }
    catch (e) { setMsg({ tone: 'error', text: t(e.message) }) } finally { setBusy(false) }
  }
  return (
    <div className="mb-3">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Warn when not synced for" unit="days" hint="Between 1 and 60" className="w-44"><Input numeric min={1} max={60} value={v} onChange={(e) => setV(e.target.value)} /></Field>
        <Button size="sm" disabled={busy || !valid || n === value} onClick={save}>{busy ? t('Saving…') : t('Save')}</Button>
      </div>
      {msg && <Notice tone={msg.tone} className="mt-2">{msg.text}</Notice>}
    </div>
  )
}

/** Rows where two edits met and one lost. Loaded only when expanded. */
function Conflicts() {
  const { t } = usePrefs()
  const [open, setOpen] = useState(false)
  const list = useApi(open ? '/sync/conflicts' : null)
  const rows = list.data || []
  const Chevron = open ? ChevronDown : ChevronRight
  return (
    <div>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-900">
        <Chevron size={16} aria-hidden /> {t('Sync conflicts')}
      </button>
      {open && (
        <div className="mt-2">
          {list.error ? <Notice tone="error">{t(list.error.message)}</Notice> : list.loading ? <Spinner /> : !rows.length ? <div className="text-sm text-ink-450">{t('No conflicts')}</div> : (
            <ul className="max-h-72 overflow-y-auto rounded-control border border-line">
              {rows.map((c) => (
                <li key={c.id} className="border-b border-line px-3 py-2 text-sm last:border-b-0">
                  <span className="block text-ink-900"><DateText value={c.at_iso} /> <DateText value={c.at_iso} mode="time" /> · {c.tbl} <span dir="ltr" className="text-ink-450">{c.row_key}</span></span>
                  <span className="block text-caption text-ink-450">{t(c.reason)}{c.source ? ` · ${c.source}` : ''}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
