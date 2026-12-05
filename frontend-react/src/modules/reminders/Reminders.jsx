import { useEffect, useMemo, useState } from 'react'
import { BellRing, CalendarClock, MessageSquareText, Pencil, Plus, Send, Syringe, Stethoscope, Trash2, Save, Check, Phone } from 'lucide-react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { useCurrentUser } from '../../lib/user.jsx'
import { usePageMeta } from '../../shell/crumbs.jsx'
import { PageHeader, LoadError } from '../../components/PageHeader.jsx'
import { Card } from '../../components/Card.jsx'
import { Button } from '../../components/Button.jsx'
import { Checkbox, Field, Input, Select, SegmentedControl, Textarea } from '../../components/Field.jsx'
import { EmptyState, Notice, Spinner } from '../../components/Feedback.jsx'
import { DateText } from '../../components/DateText.jsx'
import { PhoneText } from '../../components/PhoneText.jsx'
import { Modal } from '../../components/Modal.jsx'

export const KIND_META = {
  vaccine: { label: 'Vaccine', icon: Syringe },
  followup: { label: 'Follow-up', icon: Stethoscope },
  appointment: { label: 'Appointment', icon: CalendarClock },
  custom: { label: 'Message', icon: MessageSquareText },
}
const STATUS_TONE = {
  queued: { fg: 'var(--action-ink)', bg: 'var(--info-bg)' },
  sent: { fg: 'var(--sev-normal)', bg: 'color-mix(in srgb, var(--sev-normal) 16%, transparent)' },
  failed: { fg: 'var(--sev-severe)', bg: 'var(--danger-bg)' },
  skipped: { fg: 'var(--sev-mild)', bg: 'var(--warn-bg)' },
}
const STATUS_LABEL = { queued: 'Queued', sent: 'Sent', failed: 'Failed', skipped: 'Not sent' }
const PLACEHOLDERS = ['{owner}', '{pet}', '{date}', '{time}', '{vaccine}', '{clinic}', '{clinic_phone}']

export function StatusPill({ status }) {
  const { t } = usePrefs()
  const tone = STATUS_TONE[status] || STATUS_TONE.queued
  return <span className="whitespace-nowrap rounded-full px-2 py-0.5 text-micro font-medium" style={{ color: tone.fg, background: tone.bg }}>{t(STATUS_LABEL[status] || status)}</span>
}

function KindTag({ kind }) {
  const { t } = usePrefs()
  const m = KIND_META[kind] || KIND_META.custom
  const Icon = m.icon
  return <span className="inline-flex items-center gap-1 rounded-full bg-sunken px-2 py-0.5 text-micro font-medium text-ink-600"><Icon size={12} aria-hidden />{t(m.label)}</span>
}

/** Shown wherever reminders are used while no gateway is connected. */
export function NotConnectedNotice({ settings, className = '' }) {
  const { t } = usePrefs()
  if (!settings || settings.providerReady) return null
  return (
    <Notice tone="warn" className={className} title={t('Sending is off — no SMS/WhatsApp service is connected yet.')}>
      {t('Reminders are prepared and recorded, but nothing is delivered. Messages you “send” are logged as Not sent.')}
    </Notice>
  )
}

export default function Reminders() {
  usePageMeta('Reminders', [{ label: 'Reminders' }])
  const { digits } = usePrefs()
  const { can } = useCurrentUser()
  const [tab, setTab] = useState('due')
  const [composing, setComposing] = useState(false)
  const settings = useApi('/reminders/settings')
  const due = useApi('/reminders/due')
  const messages = useApi('/reminders/messages')

  const outbox = (messages.data || []).filter((m) => m.status === 'queued' || m.status === 'failed')
  const reloadAll = () => { due.reload(); messages.reload() }

  return (
    <div className="anim-fade">
      <PageHeader title="Reminders" subtitle="SMS and WhatsApp reminders for vaccines, follow-ups and appointments"
        actions={<Button icon={Plus} onClick={() => setComposing(true)}>New message</Button>} />
      <div data-tour="reminders-notice"><NotConnectedNotice settings={settings.data} className="mb-4" /></div>

      <div data-tour="reminders-tabs" className="mb-4 w-fit max-w-full"><SegmentedControl value={tab} onChange={setTab} label="Reminders"
        items={[
          { value: 'due', label: 'Due', count: due.data ? digits(due.data.length) : undefined },
          { value: 'outbox', label: 'Outbox', count: messages.data ? digits(outbox.length) : undefined },
          { value: 'history', label: 'History' },
          ...(can('manage_settings') ? [{ value: 'settings', label: 'Settings' }] : []),
        ]} /></div>

      {tab === 'due' && <DueTab due={due} settings={settings.data} onQueued={() => { reloadAll(); setTab('outbox') }} />}
      {tab === 'outbox' && <MessageList api={messages} rows={outbox} outbox onChange={reloadAll}
        empty={<EmptyState icon={Send} title="Outbox is empty." hint="Queue reminders from the Due tab, or write a new message." />} />}
      {tab === 'history' && <MessageList api={messages} rows={messages.data || []} onChange={reloadAll}
        empty={<EmptyState icon={BellRing} title="No reminders yet." />} />}
      {tab === 'settings' && <SettingsTab settings={settings} />}

      {composing && <ComposeModal onClose={() => setComposing(false)} onSaved={() => { setComposing(false); reloadAll(); setTab('outbox') }} />}
    </div>
  )
}

function DueTab({ due, settings, onQueued }) {
  const { t } = usePrefs()
  const [sel, setSel] = useState({})
  const [channel, setChannel] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const rows = due.data || []
  const key = (r) => `${r.kind}:${r.refType}:${r.refId}`
  const chosen = rows.filter((r) => sel[key(r)])
  const allOn = rows.length > 0 && chosen.length === rows.length

  useEffect(() => { if (settings && !channel) setChannel(settings.defaultChannel || 'sms') }, [settings, channel])

  async function queue() {
    setBusy(true); setErr('')
    try {
      await api.post('/reminders/queue', {
        items: chosen.map((r) => ({ kind: r.kind, refType: r.refType, refId: r.refId, petId: r.petId, dueIso: r.dueIso, channel })),
      })
      setSel({})
      onQueued()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  if (due.loading) return <Card><Spinner /></Card>
  if (due.error) return <Card><LoadError error={due.error} onRetry={due.reload} /></Card>
  if (!rows.length) {
    return <Card><EmptyState icon={Check} title="Nothing due right now." hint="Vaccines, follow-ups and appointments that need a reminder will appear here." /></Card>
  }
  return (
    <Card data-tour="reminders-due" className="p-0">
      <div data-tour="reminders-queue" className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <Checkbox label={allOn ? 'Clear selection' : 'Select all'} checked={allOn}
          onChange={(on) => setSel(on ? Object.fromEntries(rows.map((r) => [key(r), true])) : {})} />
        <div className="ms-auto flex flex-wrap items-center gap-2">
          <Select aria-label={t('Channel')} value={channel} onChange={(e) => setChannel(e.target.value)} className="w-auto! min-w-[7.5rem]">
            <option value="sms">SMS</option>
            <option value="whatsapp">WhatsApp</option>
          </Select>
          <Button icon={Send} disabled={!chosen.length || busy} onClick={queue}>
            {t('Queue {n}', { n: chosen.length || '' }).trim()}
          </Button>
        </div>
      </div>
      {err && <Notice tone="error" className="m-3">{err}</Notice>}
      <ul>
        {rows.map((r) => (
          <li key={key(r)} className="border-b border-line last:border-b-0">
            <label className="flex cursor-pointer items-start gap-3 px-4 py-3 hover:bg-hover">
              <input type="checkbox" className="mt-1 h-[18px] w-[18px] shrink-0 accent-[var(--action)]"
                checked={!!sel[key(r)]} onChange={(e) => setSel((s) => ({ ...s, [key(r)]: e.target.checked }))} />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-medium text-ink-900">{r.petName}</span>
                  <KindTag kind={r.kind} />
                  <span className="text-caption text-ink-450">{t(r.label)}</span>
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-caption text-ink-450">
                  <span>{r.ownerName || '—'}</span>
                  {r.toPhone
                    ? <span className="inline-flex items-center gap-1 tnum"><Phone size={12} aria-hidden /><PhoneText value={r.toPhone} /></span>
                    : <span className="text-sev-moderate">{t('No mobile number')}</span>}
                </span>
              </span>
              <span className={`shrink-0 text-end text-caption ${r.overdue ? 'text-sev-severe' : 'text-ink-600'}`}>
                {r.overdue && <span className="block font-medium">{t('Overdue')}</span>}
                <DateText value={r.dueIso} />
              </span>
            </label>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function MessageList({ api: msgs, rows, outbox = false, onChange, empty }) {
  const { t } = usePrefs()
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState(null)
  const [result, setResult] = useState('')

  async function act(fn, id) { setBusy(id); try { await fn() ; onChange() } finally { setBusy(null) } }
  async function sendAll() {
    setBusy('all')
    try {
      const r = await api.post('/reminders/send-queued')
      const c = r.counts || {}
      setResult(t('{sent} sent · {skipped} not sent · {failed} failed', { sent: c.sent || 0, skipped: c.skipped || 0, failed: c.failed || 0 }))
      onChange()
    } finally { setBusy(null) }
  }

  if (msgs.loading) return <Card><Spinner /></Card>
  if (msgs.error) return <Card><LoadError error={msgs.error} onRetry={msgs.reload} /></Card>
  return (
    <Card className="p-0">
      {outbox && (rows.length > 0 || result) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <span className="text-sm text-ink-450">{result}</span>
          {rows.length > 0 && <Button icon={Send} onClick={sendAll} disabled={busy === 'all'}>{t('Send all')}</Button>}
        </div>
      )}
      {!rows.length ? empty : (
        <ul>
          {rows.map((m) => (
            <li key={m.id} className="border-b border-line px-4 py-3 last:border-b-0">
              <div className="flex flex-wrap items-center gap-2">
                <KindTag kind={m.kind} />
                <StatusPill status={m.status} />
                <span className="text-micro uppercase text-ink-300">{m.channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}</span>
                <span className="ms-auto text-caption text-ink-450 tnum">
                  {m.toPhone ? <PhoneText value={m.toPhone} /> : <span className="text-sev-moderate">{t('No mobile number')}</span>}
                </span>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-sm text-ink-900" dir="auto">{m.body}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-450">
                <span><DateText value={m.sentAtIso || m.createdAtIso} /></span>
                {m.createdBy && <span>{m.createdBy}</span>}
                {m.error && <span className="text-sev-moderate">{t(m.error)}</span>}
                <span className="ms-auto flex items-center gap-1">
                  {m.status !== 'sent' && (
                    <>
                      <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEditing(m)}>Edit</Button>
                      <Button size="sm" variant="ghost" icon={Send} disabled={busy === m.id}
                        onClick={() => act(() => api.post(`/reminders/messages/${m.id}/send`), m.id)}>Send</Button>
                    </>
                  )}
                  <Button size="sm" variant="ghost" icon={Trash2} aria-label={t('Delete')} disabled={busy === m.id}
                    onClick={() => { if (window.confirm(t('Delete this message?'))) act(() => api.del(`/reminders/messages/${m.id}`), m.id) }} />
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && <EditModal msg={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); onChange() }} />}
    </Card>
  )
}

function EditModal({ msg, onClose, onSaved }) {
  const { t } = usePrefs()
  const [body, setBody] = useState(msg.body)
  const [phone, setPhone] = useState(msg.toPhone || '')
  const [channel, setChannel] = useState(msg.channel)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function save() {
    setBusy(true); setErr('')
    try { await api.put(`/reminders/messages/${msg.id}`, { body, toPhone: phone, channel }); onSaved() } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title="Edit message"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button icon={Save} onClick={save} disabled={busy || !body.trim()}>Save</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Mobile number"><Input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" dir="ltr" /></Field>
        <Field label="Channel">
          <Select value={channel} onChange={(e) => setChannel(e.target.value)}>
            <option value="sms">SMS</option><option value="whatsapp">WhatsApp</option>
          </Select>
        </Field>
        <Field label="Message" className="sm:col-span-2" hint={t('{n} characters', { n: body.length })}>
          <Textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} dir="auto" />
        </Field>
        {err && <Notice tone="error" className="sm:col-span-2">{err}</Notice>}
      </div>
    </Modal>
  )
}

/** New free-text message to an owner. `petId` preselects the patient (patient profile). */
export function ComposeModal({ petId, onClose, onSaved }) {
  const { t } = usePrefs()
  const pets = useApi(petId ? null : '/pets')
  const settings = useApi('/reminders/settings')
  const [pet, setPet] = useState(petId ? String(petId) : '')
  const [kind, setKind] = useState('custom')
  const [channel, setChannel] = useState('')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => { if (settings.data && !channel) setChannel(settings.data.defaultChannel) }, [settings.data, channel])
  // Start from the kind's template, rendered for the chosen patient.
  useEffect(() => {
    if (!pet) return
    let alive = true
    api.post('/reminders/preview', { kind, petId: Number(pet) }).then((r) => { if (alive) setBody(r.text) }).catch(() => {})
    return () => { alive = false }
  }, [kind, pet])

  async function save(sendNow) {
    setBusy(true); setErr('')
    try {
      const m = await api.post('/reminders/messages', { kind, petId: Number(pet), channel, body })
      if (sendNow) await api.post(`/reminders/messages/${m.id}/send`)
      onSaved?.(m)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  const petOptions = useMemo(() => (pets.data || []).filter((p) => !p.archived).sort((a, b) => a.name.localeCompare(b.name)), [pets.data])
  return (
    <Modal open onClose={onClose} title="New message"
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="secondary" onClick={() => save(false)} disabled={busy || !pet || !body.trim()}>Add to outbox</Button>
        <Button icon={Send} onClick={() => save(true)} disabled={busy || !pet || !body.trim()}>Send now</Button>
      </>}>
      <div className="space-y-3">
        <NotConnectedNotice settings={settings.data} />
        <div className="grid gap-3 sm:grid-cols-3">
          {!petId && (
            <Field label="Patient" required className="sm:col-span-3">
              <Select value={pet} onChange={(e) => setPet(e.target.value)}>
                <option value="">{t('— Select patient —')}</option>
                {petOptions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            </Field>
          )}
          <Field label="Template" className="sm:col-span-2">
            <Select value={kind} onChange={(e) => setKind(e.target.value)}>
              {Object.entries(KIND_META).map(([k, m]) => <option key={k} value={k}>{t(m.label)}</option>)}
            </Select>
          </Field>
          <Field label="Channel">
            <Select value={channel} onChange={(e) => setChannel(e.target.value)}>
              <option value="sms">SMS</option><option value="whatsapp">WhatsApp</option>
            </Select>
          </Field>
        </div>
        <Field label="Message" hint={t('{n} characters', { n: body.length })}>
          <Textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} dir="auto" placeholder="Pick a patient to start from a template" />
        </Field>
        {err && <Notice tone="error">{err}</Notice>}
      </div>
    </Modal>
  )
}

function SettingsTab({ settings }) {
  const { t } = usePrefs()
  const [form, setForm] = useState(null)
  const [preview, setPreview] = useState({})
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [err, setErr] = useState('')
  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setSaved(false) }

  useEffect(() => { if (settings.data) setForm({ ...settings.data, templates: { ...settings.data.templates } }) }, [settings.data])

  async function previewKind(kind) {
    const r = await api.post('/reminders/preview', { kind, body: form.templates[kind] })
    setPreview((p) => ({ ...p, [kind]: r.text }))
  }
  async function save() {
    setBusy(true); setErr('')
    try {
      await api.put('/reminders/settings', {
        enabled: form.enabled, provider: form.provider, defaultChannel: form.defaultChannel,
        senderLine: form.senderLine || null,
        vaccineDaysBefore: parseInt(form.vaccineDaysBefore, 10) || 0,
        followupDaysBefore: parseInt(form.followupDaysBefore, 10) || 0,
        appointmentHoursBefore: parseInt(form.appointmentHoursBefore, 10) || 0,
        templates: form.templates,
      })
      await settings.reload()
      setSaved(true)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  if (settings.error) return <Card><LoadError error={settings.error} onRetry={settings.reload} /></Card>
  if (settings.loading || !form) return <Card><Spinner /></Card>
  const prov = (form.providers || []).find((p) => p.key === form.provider)
  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="mb-3 text-caption font-medium uppercase tracking-wide text-ink-450">{t('Delivery')}</div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Service" hint={prov?.key === 'disabled' ? 'Messages are prepared and recorded only.' : prov && !prov.implemented ? 'Not connected yet — see NEXT-STEPS.md to activate.' : undefined}>
            <Select value={form.provider} onChange={(e) => set('provider', e.target.value)}>
              {(form.providers || []).map((p) => (
                <option key={p.key} value={p.key}>{t(p.label)}{p.key !== 'disabled' && !p.implemented ? ` — ${t('not connected')}` : ''}</option>
              ))}
            </Select>
          </Field>
          <Field label="Default channel">
            <Select value={form.defaultChannel} onChange={(e) => set('defaultChannel', e.target.value)}>
              <option value="sms">SMS</option><option value="whatsapp">WhatsApp</option>
            </Select>
          </Field>
          <Field label="Sender line" hint="The SMS line number from your provider"><Input value={form.senderLine || ''} onChange={(e) => set('senderLine', e.target.value)} dir="ltr" /></Field>
          <div className="flex items-end pb-1">
            <Checkbox label="Enable sending" hint="Stays inactive until a connected service is chosen"
              checked={!!form.enabled} onChange={(v) => set('enabled', v)} />
          </div>
        </div>
      </Card>

      <Card className="p-5">
        <div className="mb-3 text-caption font-medium uppercase tracking-wide text-ink-450">{t('When to remind')}</div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Vaccines" unit="days before"><Input numeric value={form.vaccineDaysBefore} onChange={(e) => set('vaccineDaysBefore', e.target.value)} /></Field>
          <Field label="Follow-ups" unit="days before"><Input numeric value={form.followupDaysBefore} onChange={(e) => set('followupDaysBefore', e.target.value)} /></Field>
          <Field label="Appointments" unit="hours before"><Input numeric value={form.appointmentHoursBefore} onChange={(e) => set('appointmentHoursBefore', e.target.value)} /></Field>
        </div>
      </Card>

      <Card className="p-5">
        <div className="mb-1 text-caption font-medium uppercase tracking-wide text-ink-450">{t('Message templates')}</div>
        <p className="mb-3 text-caption text-ink-450">{t('Placeholders:')} <span dir="ltr" className="tnum">{PLACEHOLDERS.join('  ')}</span></p>
        <div className="space-y-4">
          {Object.entries(KIND_META).map(([k, m]) => (
            <div key={k}>
              <Field label={m.label}>
                <Textarea rows={3} dir="auto" value={form.templates[k] || ''}
                  onChange={(e) => set('templates', { ...form.templates, [k]: e.target.value })} />
              </Field>
              <div className="mt-1.5 flex flex-wrap items-start gap-2">
                <Button size="sm" variant="ghost" onClick={() => previewKind(k)}>Preview</Button>
                {preview[k] && <p className="min-w-0 flex-1 rounded-control bg-sunken px-3 py-2 text-sm text-ink-600" dir="auto">{preview[k]}</p>}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {err && <Notice tone="error">{err}</Notice>}
      <div className="flex items-center justify-end gap-3">
        {saved && <span className="inline-flex items-center gap-1 text-sm text-sev-normal"><Check size={15} />{t('Saved')}</span>}
        <Button icon={Save} onClick={save} disabled={busy}>Save settings</Button>
      </div>
    </div>
  )
}
