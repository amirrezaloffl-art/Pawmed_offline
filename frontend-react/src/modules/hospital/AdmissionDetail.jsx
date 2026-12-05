import { useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AlertTriangle, Check, ChevronLeft, ChevronRight, LogOut, Pencil, Plus, SkipForward, Trash2, Undo2 } from 'lucide-react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { useCurrentUser } from '../../lib/user.jsx'
import { usePageMeta } from '../../shell/crumbs.jsx'
import { isoDay } from '../../lib/calendar.js'
import { SPECIES_EMOJI, speciesLabel } from '../../lib/format.js'
import { PageHeader, LoadError } from '../../components/PageHeader.jsx'
import { Card } from '../../components/Card.jsx'
import { Button } from '../../components/Button.jsx'
import { Checkbox, Field, Input, SegmentedControl, Select, Textarea } from '../../components/Field.jsx'
import { EmptyState, Notice, Spinner } from '../../components/Feedback.jsx'
import { DateText } from '../../components/DateText.jsx'
import { Modal } from '../../components/Modal.jsx'
import { daysIn, newId, slotsFor, todayIso } from './schedule.js'
import { RecordHistory } from '../activity/AuditTrail.jsx'

const STATE_STYLE = {
  given: { fg: 'var(--sev-normal)', bg: 'color-mix(in srgb, var(--sev-normal) 14%, transparent)', label: 'Given' },
  skipped: { fg: 'var(--ink-450)', bg: 'var(--surface-sunken)', label: 'Skipped' },
  overdue: { fg: 'var(--sev-severe)', bg: 'var(--danger-bg)', label: 'Overdue' },
  due: { fg: 'var(--action-ink)', bg: 'var(--info-bg)', label: 'Due' },
}
const ROUTES = ['PO', 'IV', 'IM', 'SC', 'Topical', 'Inhaled', 'Rectal', 'Ophthalmic', 'Otic']
const shiftDay = (iso, n) => { const d = new Date(`${iso}T12:00`); d.setDate(d.getDate() + n); return isoDay(d) }
const nowLocal = () => { const d = new Date(); d.setSeconds(0, 0); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) }

export default function AdmissionDetail() {
  const { id } = useParams()
  const { t, digits } = usePrefs()
  const { displayName } = useCurrentUser()
  const adm = useApi(`/admissions/${id}`)
  const pets = useApi('/pets')
  const pet = useMemo(() => (pets.data || []).find((p) => p.id === adm.data?.petId), [pets.data, adm.data])
  usePageMeta(pet?.name || 'Admission', [{ label: 'Hospital', to: '/hospital' }, { label: pet?.name || '…' }])
  const [tab, setTab] = useState('sheet')
  const [discharging, setDischarging] = useState(false)
  const [err, setErr] = useState('')

  // Saves PUT the whole admission, so run them one at a time on the latest server copy:
  // two quick ticks on the sheet must not overwrite each other. A patch may be a
  // function of that latest copy.
  const latest = useRef(null)
  const seen = useRef(null)
  const queue = useRef(Promise.resolve())
  if (adm.data !== seen.current) { seen.current = adm.data; latest.current = adm.data }
  function save(patch) {
    setErr('')
    queue.current = queue.current.then(async () => {
      try {
        const a = latest.current
        const next = await api.put(`/admissions/${a.id}`, { ...a, ...(typeof patch === 'function' ? patch(a) : patch) })
        latest.current = next
        adm.setData(next)
      } catch (e) { setErr(e.message) }
    })
    return queue.current
  }

  if (adm.loading) return <Spinner />
  if (adm.error) return <LoadError error={adm.error} onRetry={adm.reload} />
  const a = adm.data
  const open = a.status === 'admitted'

  return (
    <div className="anim-fade">
      <PageHeader
        title={<span className="inline-flex items-center gap-2"><span aria-hidden>{pet ? SPECIES_EMOJI[pet.species] || '🐾' : '🐾'}</span>{pet?.name || t('Patient')}</span>}
        subtitle={[pet && speciesLabel(pet.species), a.kennel && `${t('Kennel')} ${digits(a.kennel)}`, t('Day {n}', { n: digits(daysIn(a)) }), a.attending].filter(Boolean).join(' · ')}
        actions={open ? <>
          <RecordHistory table="admissions" rowId={a.id} size="md" />
          <Button variant="secondary" icon={AlertTriangle} onClick={() => save((cur) => ({ critical: !cur.critical }))}>{a.critical ? t('Clear critical') : t('Mark critical')}</Button>
          <Button icon={LogOut} onClick={() => setDischarging(true)}>Discharge</Button>
        </> : <Link to={`/patients/${a.petId}`} className="text-sm font-medium text-action-ink hover:underline">{t('Open patient')}</Link>}>
      </PageHeader>

      {!open && <Notice className="mb-4" title={t('Discharged')}><DateText value={a.dischargedAtIso} mode="long" />{a.dischargeNotes ? ` — ${a.dischargeNotes}` : ''}</Notice>}
      {a.critical && open && <Notice tone="error" className="mb-4" title={t('Critical patient')}>{a.reason}</Notice>}
      {err && <Notice tone="error" className="mb-4">{err}</Notice>}

      <div data-tour="admission-tabs" className="mb-4 w-fit max-w-full"><SegmentedControl value={tab} onChange={setTab} label="Admission"
        items={[{ value: 'sheet', label: 'Treatment sheet' }, { value: 'vitals', label: 'Vitals' }, { value: 'notes', label: 'Details' }]} /></div>

      {tab === 'sheet' && <TreatmentSheet a={a} open={open} save={save} by={displayName} />}
      {tab === 'vitals' && <Vitals a={a} open={open} save={save} by={displayName} />}
      {tab === 'notes' && <Details a={a} save={save} />}

      {discharging && (
        <DischargeModal a={a} onClose={() => setDischarging(false)}
          onDone={(next) => { setDischarging(false); adm.setData(next) }} />
      )}
    </div>
  )
}

// ── Treatment sheet ───────────────────────────────────────────────────────────

function TreatmentSheet({ a, open, save, by }) {
  const { t, fmt, digits } = usePrefs()
  const [day, setDay] = useState(todayIso())
  const [editing, setEditing] = useState(null) // treatment | 'new'
  const slots = slotsFor(a, day)
  const treatments = a.treatments || []

  function mark(slot, patch) {
    const rec = patch ? [{ treatmentId: slot.treatmentId, scheduledIso: slot.scheduledIso, by, ...patch }] : []
    save((cur) => ({ administrations: [...(cur.administrations || []).filter((x) => !(x.treatmentId === slot.treatmentId && x.scheduledIso === slot.scheduledIso)), ...rec] }))
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_320px]">
      <Card data-tour="admission-sheet" className="p-0">
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <button type="button" aria-label={t('Previous day')} onClick={() => setDay(shiftDay(day, -1))} className="inline-flex h-8 w-8 items-center justify-center rounded-control text-ink-600 hover:bg-hover rtl:rotate-180"><ChevronLeft size={17} /></button>
          <button type="button" onClick={() => setDay(todayIso())} className="h-8 rounded-control px-2.5 text-sm font-medium text-ink-600 hover:bg-hover">{t('Today')}</button>
          <button type="button" aria-label={t('Next day')} onClick={() => setDay(shiftDay(day, 1))} className="inline-flex h-8 w-8 items-center justify-center rounded-control text-ink-600 hover:bg-hover rtl:rotate-180"><ChevronRight size={17} /></button>
          <span className="ms-auto text-card font-semibold text-ink-900">{fmt(day, { mode: 'full' })}</span>
        </div>
        {slots.length === 0 ? (
          <EmptyState compact title="Nothing scheduled for this day." hint={treatments.length ? undefined : 'Add a treatment with its times to build the sheet.'} />
        ) : (
          <ul>
            {slots.map((s) => {
              const st = STATE_STYLE[s.state]
              return (
                <li key={`${s.treatmentId}-${s.time}`} className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0">
                  <span className="w-12 shrink-0 text-base font-semibold text-ink-900 tnum">{digits(s.time)}</span>
                  <span className="min-w-[10rem] flex-1">
                    <span className="block truncate font-medium text-ink-900">{s.name}</span>
                    <span className="block truncate text-caption text-ink-450">{[s.dose, s.route].filter(Boolean).join(' · ')}
                      {s.rec?.givenIso ? ` · ${t('by')} ${s.rec.by || '—'} ${digits(s.rec.givenIso.slice(11, 16))}` : ''}</span>
                  </span>
                  <span className="ms-auto rounded-full px-2 py-0.5 text-micro font-medium" style={{ color: st.fg, background: st.bg }}>{t(st.label)}</span>
                  {open && (s.state === 'due' || s.state === 'overdue' ? (
                    <span className="flex gap-1">
                      <Button size="sm" icon={Check} onClick={() => mark(s, { givenIso: nowLocal() })}>Given</Button>
                      <Button size="sm" variant="ghost" icon={SkipForward} aria-label={t('Skip')} onClick={() => mark(s, { skipped: true })} />
                    </span>
                  ) : (
                    <Button size="sm" variant="ghost" icon={Undo2} aria-label={t('Undo')} onClick={() => mark(s, null)} />
                  ))}
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <Card data-tour="admission-treatments" className="h-max p-0">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <span className="text-caption font-medium uppercase tracking-wide text-ink-450">{t('Treatments')}</span>
          {open && <Button size="sm" variant="ghost" icon={Plus} onClick={() => setEditing('new')}>Add</Button>}
        </div>
        {treatments.length === 0 ? <div className="px-4 py-5 text-caption text-ink-450">{t('No treatments yet.')}</div> : (
          <ul>
            {treatments.map((tr) => (
              <li key={tr.id}>
                <button type="button" disabled={!open} onClick={() => setEditing(tr)}
                  className={`flex w-full items-start gap-2 border-b border-line px-4 py-2.5 text-start last:border-b-0 hover:bg-hover ${tr.active === false ? 'opacity-50' : ''}`}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-ink-900">{tr.name}</span>
                    <span className="block text-caption text-ink-450">{[tr.dose, tr.route].filter(Boolean).join(' · ')}</span>
                    <span className="block text-caption text-ink-600 tnum">{(tr.times || []).map(digits).join(' · ') || t('As needed')}</span>
                  </span>
                  {open && <Pencil size={14} className="mt-1 shrink-0 text-ink-300" aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {editing && (
        <TreatmentModal tr={editing === 'new' ? null : editing} onClose={() => setEditing(null)}
          onSave={(tr) => {
            const list = editing === 'new' ? [...treatments, tr] : treatments.map((x) => (x.id === tr.id ? tr : x))
            save({ treatments: list }); setEditing(null)
          }}
          onDelete={editing !== 'new' ? () => { save({ treatments: treatments.filter((x) => x.id !== editing.id) }); setEditing(null) } : undefined} />
      )}
    </div>
  )
}

function TreatmentModal({ tr, onClose, onSave, onDelete }) {
  const { t } = usePrefs()
  const [f, setF] = useState(() => tr ? { ...tr, times: [...(tr.times || [])] } : { id: newId(), name: '', dose: '', route: 'PO', times: ['08:00'], notes: '', active: true, homeCare: false, startDay: todayIso() })
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  const presets = { 'SID': ['08:00'], 'BID': ['08:00', '20:00'], 'TID': ['08:00', '16:00', '00:00'], 'QID': ['06:00', '12:00', '18:00', '00:00'] }
  return (
    <Modal open onClose={onClose} title={tr ? 'Edit treatment' : 'Add treatment'}
      footer={<>
        {onDelete && <Button variant="ghost" icon={Trash2} className="me-auto text-sev-severe" onClick={() => { if (window.confirm(t('Remove this treatment?'))) onDelete() }}>Remove</Button>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button onClick={() => onSave({ ...f, times: [...new Set(f.times.filter(Boolean))].sort() })} disabled={!f.name.trim()}>Save</Button>
      </>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Medication / treatment" required className="sm:col-span-2"><Input value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Cefazolin 22 mg/kg" /></Field>
        <Field label="Dose"><Input value={f.dose} onChange={(e) => set('dose', e.target.value)} placeholder="e.g. 0.8 ml" /></Field>
        <Field label="Route">
          <Select value={f.route} onChange={(e) => set('route', e.target.value)}>
            {ROUTES.map((r) => <option key={r} value={r}>{r}</option>)}
          </Select>
        </Field>
        <div className="sm:col-span-2">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span className="text-micro font-medium text-ink-450">{t('Times')}</span>
            {Object.entries(presets).map(([k, v]) => (
              <button key={k} type="button" onClick={() => set('times', v)} className="rounded-full border border-line-strong px-2.5 py-0.5 text-caption text-ink-600 hover:bg-hover">{k}</button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {f.times.map((tm, i) => (
              <span key={i} className="flex items-center gap-1">
                <Input type="time" value={tm} onChange={(e) => set('times', f.times.map((x, j) => (j === i ? e.target.value : x)))} className="w-32" />
                <button type="button" aria-label={t('Remove')} onClick={() => set('times', f.times.filter((_, j) => j !== i))} className="rounded-full p-1.5 text-ink-450 hover:bg-hover"><Trash2 size={14} /></button>
              </span>
            ))}
            <Button size="sm" variant="ghost" icon={Plus} onClick={() => set('times', [...f.times, '12:00'])}>Add time</Button>
          </div>
        </div>
        <Field label="Notes" className="sm:col-span-2"><Textarea rows={2} value={f.notes} onChange={(e) => set('notes', e.target.value)} dir="auto" /></Field>
        <Checkbox label="Active" hint="Untick to stop the treatment without deleting its history" checked={f.active !== false} onChange={(v) => set('active', v)} />
        <Checkbox label="Continue at home" hint="Printed on the discharge instructions" checked={!!f.homeCare} onChange={(v) => set('homeCare', v)} />
      </div>
    </Modal>
  )
}

// ── Vitals ────────────────────────────────────────────────────────────────────

const VITALS = [
  { k: 'tempC', label: 'Temp', unit: '°C', color: 'var(--sev-moderate)' },
  { k: 'hr', label: 'Heart rate', unit: 'bpm', color: 'var(--sev-severe)' },
  { k: 'rr', label: 'Resp. rate', unit: '/min', color: 'var(--series-1)' },
  { k: 'weightKg', label: 'Weight', unit: 'kg', color: 'var(--series-2)' },
]

function Spark({ values, color }) {
  const pts = values.map(Number).filter((v) => Number.isFinite(v))
  if (pts.length < 2) return null
  const min = Math.min(...pts); const max = Math.max(...pts); const span = max - min || 1
  const W = 120; const H = 32
  const d = pts.map((v, i) => `${i === 0 ? 'M' : 'L'}${(i / (pts.length - 1)) * W},${H - 3 - ((v - min) / span) * (H - 6)}`).join(' ')
  return <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden><path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
}

function Vitals({ a, open, save, by }) {
  const { t, fmt, digits } = usePrefs()
  const [f, setF] = useState({ tempC: '', hr: '', rr: '', weightKg: '', pain: '', mm: '', crt: '', note: '' })
  const rows = [...(a.vitals || [])].sort((x, y) => (y.atIso || '').localeCompare(x.atIso || ''))
  const chrono = [...rows].reverse()
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  const empty = !Object.values(f).some((v) => String(v).trim())

  return (
    <div className="space-y-4">
      <div data-tour="admission-vitals-latest" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {VITALS.map((v) => {
          const last = rows.find((r) => r[v.k])
          return (
            <Card key={v.k} className="p-3.5">
              <div className="text-micro font-medium uppercase tracking-wide text-ink-450">{t(v.label)}</div>
              <div className="mt-1 flex items-end justify-between gap-2">
                <span className="text-[18px] font-semibold text-ink-900 tnum">{last ? digits(last[v.k]) : '—'}<span className="unit">{v.unit}</span></span>
                <Spark values={chrono.map((r) => r[v.k]).filter((x) => x !== '' && x != null)} color={v.color} />
              </div>
            </Card>
          )
        })}
      </div>

      {open && (
        <Card data-tour="admission-vitals-form" className="p-4">
          <div className="mb-3 text-caption font-medium uppercase tracking-wide text-ink-450">{t('Record vitals')}</div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="Temperature" unit="°C"><Input inputMode="decimal" value={f.tempC} onChange={(e) => set('tempC', e.target.value)} /></Field>
            <Field label="Heart rate" unit="bpm"><Input inputMode="numeric" value={f.hr} onChange={(e) => set('hr', e.target.value)} /></Field>
            <Field label="Resp. rate" unit="/min"><Input inputMode="numeric" value={f.rr} onChange={(e) => set('rr', e.target.value)} /></Field>
            <Field label="Weight" unit="kg"><Input inputMode="decimal" value={f.weightKg} onChange={(e) => set('weightKg', e.target.value)} /></Field>
            <Field label="Pain score" unit="0–4">
              <Select value={f.pain} onChange={(e) => set('pain', e.target.value)}>
                <option value="">—</option>{[0, 1, 2, 3, 4].map((n) => <option key={n} value={String(n)}>{n}</option>)}
              </Select>
            </Field>
            <Field label="Mucous membranes">
              <Select value={f.mm} onChange={(e) => set('mm', e.target.value)}>
                <option value="">—</option>{['Pink', 'Pale', 'Cyanotic', 'Icteric', 'Injected'].map((n) => <option key={n} value={n}>{t(n)}</option>)}
              </Select>
            </Field>
            <Field label="CRT" unit="s"><Input inputMode="decimal" value={f.crt} onChange={(e) => set('crt', e.target.value)} /></Field>
            <Field label="Note"><Input value={f.note} onChange={(e) => set('note', e.target.value)} /></Field>
          </div>
          <div className="mt-3 flex justify-end">
            <Button icon={Plus} disabled={empty} onClick={() => { save((cur) => ({ vitals: [...(cur.vitals || []), { ...f, atIso: nowLocal(), by }] })); setF({ tempC: '', hr: '', rr: '', weightKg: '', pain: '', mm: '', crt: '', note: '' }) }}>Add reading</Button>
          </div>
        </Card>
      )}

      <Card data-tour="admission-vitals-log" className="p-0">
        {rows.length === 0 ? <EmptyState compact title="No vitals recorded yet." /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead><tr className="text-caption text-ink-450">
                {['Time', 'Temp', 'HR', 'RR', 'Weight', 'Pain', 'MM', 'CRT', 'Note', 'By'].map((h) => <th key={h} className="border-b border-line px-3 py-2 text-start font-medium">{t(h)}</th>)}
              </tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="text-ink-600 tnum">
                    <td className="border-b border-line px-3 py-2 text-ink-900">{fmt(r.atIso, { mode: 'short' })} {digits((r.atIso || '').slice(11, 16))}</td>
                    {['tempC', 'hr', 'rr', 'weightKg', 'pain'].map((k) => <td key={k} className="border-b border-line px-3 py-2">{r[k] ? digits(r[k]) : '—'}</td>)}
                    <td className="border-b border-line px-3 py-2">{r.mm ? t(r.mm) : '—'}</td>
                    <td className="border-b border-line px-3 py-2">{r.crt ? digits(r.crt) : '—'}</td>
                    <td className="border-b border-line px-3 py-2">{r.note || ''}</td>
                    <td className="border-b border-line px-3 py-2">{r.by || ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}

// ── Details / discharge ───────────────────────────────────────────────────────

function Details({ a, save }) {
  const { t } = usePrefs()
  const [f, setF] = useState({ kennel: a.kennel || '', reason: a.reason || '', attending: a.attending || '', diet: a.diet || '' })
  const [saved, setSaved] = useState(false)
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setSaved(false) }
  return (
    <Card data-tour="admission-details" className="p-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Kennel"><Input value={f.kennel} onChange={(e) => set('kennel', e.target.value)} /></Field>
        <Field label="Attending vet"><Input value={f.attending} onChange={(e) => set('attending', e.target.value)} /></Field>
        <Field label="Reason for admission" className="sm:col-span-2"><Textarea rows={3} value={f.reason} onChange={(e) => set('reason', e.target.value)} dir="auto" /></Field>
        <Field label="Diet" className="sm:col-span-2"><Textarea rows={2} value={f.diet} onChange={(e) => set('diet', e.target.value)} dir="auto" /></Field>
        <div className="text-caption text-ink-450 sm:col-span-2">{t('Admitted')} <DateText value={a.admittedAtIso} mode="long" /></div>
      </div>
      <div className="mt-4 flex items-center justify-end gap-3">
        {saved && <span className="inline-flex items-center gap-1 text-sm text-sev-normal"><Check size={15} />{t('Saved')}</span>}
        <Button onClick={async () => { await save(f); setSaved(true) }}>Save</Button>
      </div>
    </Card>
  )
}

function DischargeModal({ a, onClose, onDone }) {
  const { t } = usePrefs()
  const [notes, setNotes] = useState(a.dischargeNotes || '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function go() {
    setBusy(true); setErr('')
    try { onDone(await api.post(`/admissions/${a.id}/discharge`, { dischargeNotes: notes })) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title="Discharge patient"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button icon={LogOut} onClick={go} disabled={busy}>Discharge</Button></>}>
      <Field label="Discharge summary" hint="Print home-care instructions from the patient’s Documents card afterwards.">
        <Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} dir="auto" />
      </Field>
      {err && <Notice tone="error" className="mt-3">{err}</Notice>}
      <p className="mt-3 text-caption text-ink-450">{t('Treatments marked “Continue at home” will be listed on the discharge instructions.')}</p>
    </Modal>
  )
}
