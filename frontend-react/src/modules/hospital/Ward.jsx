import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { BedDouble, Plus, AlertTriangle, Clock3, Thermometer, HeartPulse } from 'lucide-react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { usePageMeta } from '../../shell/crumbs.jsx'
import { SPECIES_EMOJI } from '../../lib/format.js'
import { PageHeader, LoadError } from '../../components/PageHeader.jsx'
import { Card } from '../../components/Card.jsx'
import { Button } from '../../components/Button.jsx'
import { Checkbox, Field, Input, Select, SegmentedControl, Textarea } from '../../components/Field.jsx'
import { EmptyState, Notice, Spinner } from '../../components/Feedback.jsx'
import { DateText } from '../../components/DateText.jsx'
import { Modal } from '../../components/Modal.jsx'
import { dueToday, daysIn } from './schedule.js'
import { useBranchScope } from '../../lib/branch.jsx'
import { useTourOnce } from '../../lib/tour.jsx'

export default function Ward() {
  usePageMeta('Hospital', [{ label: 'Hospital' }])
  const { t, digits } = usePrefs()
  const navigate = useNavigate()
  const [view, setView] = useState('admitted')
  const [params, setParams] = useSearchParams()
  const [admitting, setAdmitting] = useState(false) // false | true | <petId>
  useTourOnce('admit-form', !!admitting)
  // ?admit=<petId> (or bare ?admit= from the command palette) opens the admit modal, then is cleared.
  useEffect(() => {
    if (!params.has('admit')) return
    setAdmitting(params.get('admit') || true)
    params.delete('admit'); setParams(params, { replace: true })
  }, [params]) // eslint-disable-line react-hooks/exhaustive-deps
  const admissions = useApi('/admissions', { interval: 60000 })
  const pets = useApi('/pets')
  const petById = useMemo(() => Object.fromEntries((pets.data || []).map((p) => [p.id, p])), [pets.data])

  const scope = useBranchScope()
  const all = (admissions.data || []).filter(scope.inScope)
  const current = all.filter((a) => a.status === 'admitted')
    .sort((a, b) => Number(b.critical) - Number(a.critical) || (a.kennel || '').localeCompare(b.kennel || '', undefined, { numeric: true }))
  const past = all.filter((a) => a.status !== 'admitted')

  return (
    <div className="anim-fade">
      <PageHeader title="Hospital" subtitle={t('{n} in hospital', { n: digits(current.length) })}
        actions={<Button icon={Plus} onClick={() => setAdmitting(true)}>Admit patient</Button>} />
      <div data-tour="hospital-views" className="mb-4 flex flex-wrap items-center gap-2">
        <SegmentedControl value={view} onChange={setView} label="Hospital"
          items={[{ value: 'admitted', label: 'Ward board', count: digits(current.length) }, { value: 'past', label: 'Discharged' }]} />
        {scope.control}
      </div>

      {admissions.loading || pets.loading ? <Card><Spinner /></Card> : admissions.error ? <Card><LoadError error={admissions.error} onRetry={admissions.reload} /></Card>
        : view === 'admitted' ? (
          current.length === 0
            ? <Card data-tour="hospital-board"><EmptyState icon={BedDouble} title="No patients in hospital." hint="Admitted and boarding patients appear here with their treatment schedule." action={<Button icon={Plus} onClick={() => setAdmitting(true)}>Admit patient</Button>} /></Card>
            : (
              <div data-tour="hospital-board" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {current.map((a) => <WardCard key={a.id} a={a} pet={petById[a.petId]} onOpen={() => navigate(`/hospital/${a.id}`)} />)}
              </div>
            )
        ) : (
          <Card className="p-0">
            {past.length === 0 ? <EmptyState compact title="No discharged stays yet." /> : (
              <ul>
                {past.map((a) => {
                  const p = petById[a.petId]
                  return (
                    <li key={a.id}>
                      <button type="button" onClick={() => navigate(`/hospital/${a.id}`)}
                        className="flex w-full items-center gap-3 border-b border-line px-4 py-3 text-start last:border-b-0 hover:bg-hover">
                        <span className="text-lg" aria-hidden>{p ? SPECIES_EMOJI[p.species] || '🐾' : '🐾'}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-ink-900">{p?.name || t('Patient')}</span>
                          <span className="block truncate text-caption text-ink-450">{a.reason || t(a.kind === 'boarding' ? 'Boarding' : 'Hospital')}</span>
                        </span>
                        <span className="text-end text-caption text-ink-450"><DateText value={a.admittedAtIso} /> → <DateText value={a.dischargedAtIso} /></span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        )}

      {admitting && <AdmitModal pets={pets.data || []} defaultPetId={typeof admitting === 'string' ? admitting : ''} onClose={() => setAdmitting(false)}
        onSaved={(a) => { setAdmitting(false); navigate(`/hospital/${a.id}`) }} />}
    </div>
  )
}

function WardCard({ a, pet, onOpen }) {
  const { t, digits } = usePrefs()
  const due = dueToday(a)
  const overdue = due.filter((d) => d.state === 'overdue').length
  const next = due.find((d) => d.state === 'due')
  const v = (a.vitals || [])[a.vitals.length - 1]
  return (
    <button type="button" onClick={onOpen}
      className={`glass flex flex-col gap-3 p-4 text-start transition-colors hover:bg-hover ${a.critical ? 'ring-1 ring-[var(--sev-severe)]' : ''}`}>
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sunken text-xl" aria-hidden>{pet ? SPECIES_EMOJI[pet.species] || '🐾' : '🐾'}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-card font-semibold text-ink-900">{pet?.name || t('Patient')}</span>
            {a.critical && <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-micro font-medium" style={{ color: 'var(--sev-severe)', background: 'var(--danger-bg)' }}><AlertTriangle size={11} />{t('Critical')}</span>}
          </span>
          <span className="block truncate text-caption text-ink-450">{a.reason || t(a.kind === 'boarding' ? 'Boarding' : 'Hospital')}</span>
        </span>
        <span className="shrink-0 text-end">
          <span className="block text-micro uppercase text-ink-300">{t('Kennel')}</span>
          <span className="block text-section font-semibold text-ink-900 tnum">{a.kennel ? digits(a.kennel) : '—'}</span>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-ink-450">
        <span>{t('Day {n}', { n: digits(daysIn(a)) })}</span>
        {overdue > 0 && <span className="font-medium text-sev-severe">{t('{n} overdue', { n: digits(overdue) })}</span>}
        {next && <span className="inline-flex items-center gap-1"><Clock3 size={12} />{digits(next.time)} · {next.name}</span>}
        {!overdue && !next && due.length > 0 && <span className="text-sev-normal">{t('All treatments done today')}</span>}
      </div>
      {v && (
        <div className="flex flex-wrap gap-x-4 text-caption text-ink-600 tnum">
          {v.tempC && <span className="inline-flex items-center gap-1"><Thermometer size={12} />{digits(v.tempC)} °C</span>}
          {v.hr && <span className="inline-flex items-center gap-1"><HeartPulse size={12} />{digits(v.hr)} bpm</span>}
          {v.rr && <span>RR {digits(v.rr)}</span>}
        </div>
      )}
    </button>
  )
}

function AdmitModal({ pets, defaultPetId = '', onClose, onSaved }) {
  const { t } = usePrefs()
  const [f, setF] = useState({ petId: String(defaultPetId || ''), kind: 'hospital', kennel: '', reason: '', attending: '', diet: '', critical: false })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  const options = useMemo(() => pets.filter((p) => !p.archived).sort((a, b) => a.name.localeCompare(b.name)), [pets])

  async function save() {
    setBusy(true); setErr('')
    try { onSaved(await api.post('/admissions', { ...f, petId: Number(f.petId) })) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title="Admit patient"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button icon={BedDouble} onClick={save} disabled={busy || !f.petId}>Admit</Button></>}>
      <div data-tour="hospital-admit-form" className="grid gap-3 sm:grid-cols-2">
        <Field label="Patient" required className="sm:col-span-2">
          <Select value={f.petId} onChange={(e) => set('petId', e.target.value)}>
            <option value="">{t('— Select patient —')}</option>
            {options.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
        <Field label="Type">
          <Select value={f.kind} onChange={(e) => set('kind', e.target.value)}>
            <option value="hospital">{t('Hospital')}</option><option value="boarding">{t('Boarding')}</option>
          </Select>
        </Field>
        <Field label="Kennel"><Input value={f.kennel} onChange={(e) => set('kennel', e.target.value)} placeholder="e.g. K3" /></Field>
        <Field label="Reason for admission" className="sm:col-span-2"><Textarea rows={2} value={f.reason} onChange={(e) => set('reason', e.target.value)} dir="auto" /></Field>
        <Field label="Attending vet"><Input value={f.attending} onChange={(e) => set('attending', e.target.value)} /></Field>
        <Field label="Diet"><Input value={f.diet} onChange={(e) => set('diet', e.target.value)} placeholder="e.g. NPO, i/d 3× daily" /></Field>
        <Checkbox label="Critical patient" hint="Shown first on the ward board" checked={f.critical} onChange={(v) => set('critical', v)} />
      </div>
      {err && <Notice tone="error" className="mt-3">{err}</Notice>}
    </Modal>
  )
}
