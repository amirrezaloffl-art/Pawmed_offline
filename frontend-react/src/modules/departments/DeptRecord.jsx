import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, Trash2, Save, UserRound } from 'lucide-react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { usePageMeta } from '../../shell/crumbs.jsx'
import { useTourOnce } from '../../lib/tour.jsx'
import { PageHeader, LoadError } from '../../components/PageHeader.jsx'
import { Card } from '../../components/Card.jsx'
import { Button } from '../../components/Button.jsx'
import { Field, Input, Select, Textarea, SegmentedControl } from '../../components/Field.jsx'
import { Notice, Spinner } from '../../components/Feedback.jsx'
import { DateText } from '../../components/DateText.jsx'
import { LineItems } from './LineItems.jsx'
import { PatientBar, PatientPicker } from './patient.jsx'
import { toIsoDay } from '../../lib/calendar.js'
import { TemplatePicker } from '../templates/TemplatePicker.jsx'
import { AttachmentsCard } from '../attachments/AttachmentsCard.jsx'
import { DentalChart } from './DentalChart.jsx'
import { BodyMap } from './BodyMap.jsx'

const pad = (n) => String(n).padStart(2, '0')
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const nowTime = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}` }
const isIso = (s) => /^\d{4}-\d{2}-\d{2}/.test(s || '')

const STORES = {
  dept: { list: (pid, key) => `/dept-records?pet_id=${encodeURIComponent(pid)}&department=${encodeURIComponent(key)}`, base: '/dept-records', dateField: 'recordDateIso', keyField: 'department' },
  lab: { list: (pid, key) => `/lab-results?pet_id=${encodeURIComponent(pid)}&test_type=${encodeURIComponent(key)}`, base: '/lab-results', dateField: 'resultDateIso', keyField: 'testType' },
}

export default function DeptRecord({ config }) {
  const { department, title, subtitle, modalities } = config
  const store = STORES[config.store || 'dept']
  const [params, setParams] = useSearchParams()
  const petId = params.get('petId')
  const [modality, setModality] = useState(modalities ? modalities[0].id : null)
  usePageMeta(title, [{ label: 'Departments' }, { label: title }])

  const pets = useApi('/pets')
  const owners = useApi('/owners')
  const services = useApi('/services')
  const inventory = useApi('/inventory')

  const pet = useMemo(() => (pets.data || []).find((p) => String(p.id) === String(petId)) || null, [pets.data, petId])
  const owner = useMemo(() => (pet ? (owners.data || []).find((o) => o.id === pet.ownerId) : null) || null, [owners.data, pet])
  // The tutorial waits for the record form: the picker alone has little to show.
  useTourOnce(`dept-${department === 'lab' ? 'laboratory' : department}`, !!pet)

  if (pets.loading) return <><PageHeader title={title} subtitle={subtitle} /><Spinner /></>
  if (!petId || !pet) {
    return <PatientPicker title={title} subtitle={subtitle} pets={pets} owners={owners} onPick={(id) => setParams({ petId: String(id) })} />
  }
  const schema = modalities ? modalities.find((m) => m.id === modality).schema : config.schema
  const deptKey = modalities ? (config.store === 'lab' ? modality : `${department}:${modality}`) : department

  return (
    <div className="anim-fade">
      <PageHeader title={title} subtitle={subtitle}
        actions={<Button variant="ghost" icon={UserRound} onClick={() => setParams({})}>Change patient</Button>} />
      <PatientBar pet={pet} owner={owner} />
      {modalities && (
        <div data-tour="dept-modalities" className="mb-4 overflow-x-auto">
          <SegmentedControl value={modality} onChange={setModality} label="Section"
            items={modalities.map((m) => ({ value: m.id, label: m.label }))} />
        </div>
      )}
      <RecordEditor key={deptKey} store={store} petId={petId} deptKey={deptKey} schema={schema} species={pet?.species}
        servicesCatalog={(services.data || []).filter((s) => !s.archived).map((s) => ({ id: s.id, name: s.name, price: s.defaultPrice || 0, category: s.category }))}
        inventoryCatalog={((inventory.data && inventory.data.items) || []).filter((it) => !it.archived).map((it) => ({ id: it.id, name: it.name, price: it.unitPrice || 0 }))}
      />
    </div>
  )
}

function RecordEditor({ store, petId, deptKey, schema, species, servicesCatalog, inventoryCatalog }) {
  const { t } = usePrefs()
  const recordsApi = useApi(store.list(petId, deptKey))
  const records = recordsApi.data || []
  const [sel, setSel] = useState(null)
  const current = sel === 'new' ? null : (sel != null ? records.find((r) => String(r.id) === String(sel)) : records[0]) || null

  const [data, setData] = useState({})
  const [date, setDate] = useState(todayIso())
  const [time, setTime] = useState(nowTime())
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    const d = current ? current[store.dateField] : null
    setData(current ? { ...(current.data || {}) } : {})
    // Legacy records store Jalali "1405/06/06" — convert so re-saving keeps the original date.
    setDate(toIsoDay(d) || todayIso())
    setTime(current ? (current.time || '') : nowTime())
  }, [current?.id, sel]) // eslint-disable-line react-hooks/exhaustive-deps

  const setField = (k, v) => setData((prev) => ({ ...prev, [k]: v }))

  async function save() {
    setSaving(true); setErr('')
    try {
      const clean = {}
      Object.entries(data).forEach(([k, v]) => { if (Array.isArray(v) ? v.length : (v != null && v !== '')) clean[k] = v })
      const body = { petId: parseInt(petId, 10) || petId, [store.keyField]: deptKey, [store.dateField]: date || todayIso(), time, data: clean }
      const saved = current ? await api.put(`${store.base}/${current.id}`, body) : await api.post(store.base, body)
      await recordsApi.reload()
      setSel(saved.id)
    } catch (e) { setErr(e.message) } finally { setSaving(false) }
  }
  async function remove() {
    if (!current || !window.confirm(t('Delete this record?'))) return
    setErr('')
    try { await api.del(`${store.base}/${current.id}`) } catch (e) { return setErr(e.message) }
    setSel(null); recordsApi.reload()
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_260px]">
      <Card className="p-5">
        <div data-tour="dept-datetime" className="mb-4 flex flex-wrap items-end gap-3">
          <Field label="Date" className="w-40"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Time" className="w-32"><Input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
          <Button variant="ghost" size="sm" icon={Plus} onClick={() => setSel('new')} className="mb-0.5">New</Button>
          <div className="mb-0.5 ms-auto"><TemplatePicker scope={deptKey} data={data} onApply={setData} /></div>
        </div>

        {recordsApi.loading ? <Spinner /> : recordsApi.error ? <LoadError error={recordsApi.error} onRetry={recordsApi.reload} /> : (
          <div data-tour="dept-form" className="space-y-6">
            {schema.sections.map((sec, i) => (
              <Section key={i} sec={sec} data={data} setField={setField} species={species} servicesCatalog={servicesCatalog} inventoryCatalog={inventoryCatalog} />
            ))}
          </div>
        )}

        {err && <Notice tone="error" className="mt-4">{err}</Notice>}

        {/* Phones: the save bar floats at the bottom so it is reachable from anywhere in a long form. */}
        <div data-tour="dept-save" className="sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 mt-6 flex items-center justify-end gap-2 max-lg:rounded-full max-lg:border max-lg:border-line-strong max-lg:bg-[var(--surface-float)] max-lg:ms-auto max-lg:w-fit max-lg:p-1.5 max-lg:shadow-float max-lg:backdrop-blur-xl lg:static">
          {current && <Button variant="ghost" icon={Trash2} onClick={remove} className="me-auto text-sev-severe">Delete</Button>}
          <Button icon={Save} onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save record'}</Button>
        </div>
      </Card>

      {current && (
        <div className="lg:col-start-1">
          <AttachmentsCard compact petId={parseInt(petId, 10) || petId} refType={store.base === '/lab-results' ? 'lab_result' : 'dept_record'} refId={current.id} title="Files for this record" />
        </div>
      )}

      <Card data-tour="dept-history" className="order-first h-max p-0 lg:order-none lg:col-start-2 lg:row-start-1">
        <div className="border-b border-line px-4 py-3 text-caption font-medium uppercase tracking-wide text-ink-450">{t('History')}</div>
        {records.length === 0 ? (
          <div className="px-4 py-6 text-caption text-ink-450">{t('No saved records yet.')}</div>
        ) : (
          <ul className="max-h-44 overflow-y-auto overscroll-contain lg:max-h-none">
            {records.map((r) => {
              const active = current && String(current.id) === String(r.id)
              const d = r[store.dateField]
              return (
                <li key={r.id}>
                  <button type="button" onClick={() => setSel(r.id)}
                    className={`flex w-full items-center justify-between gap-2 border-b border-line px-4 py-2.5 text-start text-sm last:border-b-0 ${active ? 'bg-action-soft text-action-ink' : 'text-ink-600 hover:bg-hover'}`}>
                    <span className="tnum">{isIso(d) ? <DateText value={d} /> : d}</span>
                    <span className="text-caption text-ink-450 tnum">{r.time || ''}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </div>
  )
}

function Section({ sec, data, setField, species, servicesCatalog, inventoryCatalog }) {
  if (sec.type === 'dentalchart') {
    return <div data-tour="dept-dentalchart"><SectionTitle>{sec.title}</SectionTitle><DentalChart species={species} value={data[sec.key] || {}} onChange={(v) => setField(sec.key, v)} /></div>
  }
  if (sec.type === 'bodymap') {
    return <div data-tour="dept-bodymap"><SectionTitle>{sec.title}</SectionTitle><BodyMap value={data[sec.key] || []} onChange={(v) => setField(sec.key, v)} /></div>
  }
  if (sec.type === 'items') {
    return <LineItems label={sec.label} source={sec.source}
      catalog={sec.source === 'services' ? servicesCatalog : inventoryCatalog}
      value={data[sec.key] || []} onChange={(arr) => setField(sec.key, arr)} />
  }
  if (sec.type === 'antibiogram') {
    return <Antibiogram sec={sec} data={data} setField={setField} />
  }
  if (sec.type === 'areas') {
    return (
      <div className="space-y-4">
        {sec.title && <SectionTitle>{sec.title}</SectionTitle>}
        {sec.items.map((a) => (
          <Field key={a.k} label={a.label}>
            <Textarea rows={a.rows || 3} value={data[a.k] || ''} onChange={(e) => setField(a.k, e.target.value)} />
          </Field>
        ))}
      </div>
    )
  }
  return (
    <div>
      {sec.title && <SectionTitle>{sec.title}</SectionTitle>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {sec.items.map((f) => (
          <Field key={f.k} label={f.label} unit={f.date ? undefined : f.ref}>
            {f.date
              ? <Input type="date" value={data[f.k] || ''} onChange={(e) => setField(f.k, e.target.value)} />
              : f.options
                ? <Select value={data[f.k] || ''} onChange={(e) => setField(f.k, e.target.value)}>
                    <option value="">—</option>
                    {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                  </Select>
                : <Input value={data[f.k] || ''} onChange={(e) => setField(f.k, e.target.value)} />}
          </Field>
        ))}
      </div>
    </div>
  )
}

function Antibiogram({ sec, data, setField }) {
  const { t } = usePrefs()
  const S = ['S', 'I', 'R']
  return (
    <div data-tour="dept-antibiogram">
      {sec.title && <SectionTitle>{sec.title}</SectionTitle>}
      <div className="overflow-hidden rounded-control border border-line">
        <div className="grid grid-cols-[1fr_40px_40px_40px] items-center bg-sunken px-3 py-1.5 text-micro font-medium uppercase text-ink-450">
          <span>{t('Antibiotic')}</span><span className="text-center">S</span><span className="text-center">I</span><span className="text-center">R</span>
        </div>
        {sec.items.map((ab) => (
          <div key={ab.k} className="grid grid-cols-[1fr_40px_40px_40px] items-center border-t border-line px-3 py-1.5 text-sm">
            <span className="text-ink-900">{ab.label}</span>
            {S.map((s) => (
              <span key={s} className="text-center">
                <input type="radio" name={`abx-${ab.k}`} checked={data[ab.k] === s} onChange={() => setField(ab.k, s)}
                  className="h-4 w-4 accent-[var(--action)]" aria-label={`${ab.label} ${s}`} />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

function SectionTitle({ children }) {
  const { t } = usePrefs()
  return <div className="mb-3 border-b border-line pb-2 text-caption font-medium uppercase tracking-wide text-ink-450">{typeof children === 'string' ? t(children) : children}</div>
}
