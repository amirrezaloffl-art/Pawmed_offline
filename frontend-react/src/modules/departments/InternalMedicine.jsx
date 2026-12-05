import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, Trash2, Save, UserRound, X } from 'lucide-react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { usePageMeta } from '../../shell/crumbs.jsx'
import { useTourOnce } from '../../lib/tour.jsx'
import { PageHeader, LoadError } from '../../components/PageHeader.jsx'
import { Card } from '../../components/Card.jsx'
import { Button } from '../../components/Button.jsx'
import { Field, Input, Select, Textarea } from '../../components/Field.jsx'
import { Notice, Spinner } from '../../components/Feedback.jsx'
import { DateText } from '../../components/DateText.jsx'
import { LineItems } from './LineItems.jsx'
import { PatientBar, PatientPicker } from './patient.jsx'

const pad = (n) => String(n).padStart(2, '0')
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const isIso = (s) => /^\d{4}-\d{2}-\d{2}/.test(s || '')
const emptyRx = () => ({ drugId: '', dosage: '', frequency: '', duration: '', note: '' })

export default function InternalMedicine() {
  const [params, setParams] = useSearchParams()
  const petId = params.get('petId')
  usePageMeta('Internal medicine', [{ label: 'Departments' }, { label: 'Internal medicine' }])

  const pets = useApi('/pets')
  const owners = useApi('/owners')
  const pet = useMemo(() => (pets.data || []).find((p) => String(p.id) === String(petId)) || null, [pets.data, petId])
  const owner = useMemo(() => (pet ? (owners.data || []).find((o) => o.id === pet.ownerId) : null) || null, [owners.data, pet])
  // The tutorial waits for the record form: the picker alone has little to show.
  useTourOnce('internal-medicine', !!pet)

  if (pets.loading) return <><PageHeader title="Internal medicine" /><Spinner /></>
  if (!petId || !pet) {
    return <PatientPicker title="Internal medicine" subtitle="Consultations, examinations and medical records"
      pets={pets} owners={owners} onPick={(id) => setParams({ petId: String(id) })} />
  }

  return (
    <div className="anim-fade">
      <PageHeader title="Internal medicine" subtitle="Consultations, examinations and medical records"
        actions={<Button variant="ghost" icon={UserRound} onClick={() => setParams({})}>Change patient</Button>} />
      <PatientBar pet={pet} owner={owner} />
      <Editor petId={petId} />
    </div>
  )
}

function Editor({ petId }) {
  const { t } = usePrefs()
  const recordsApi = useApi(`/medical-records`)
  const symptomsApi = useApi('/symptoms')
  const drugsApi = useApi('/drugs')
  const servicesApi = useApi('/services')
  const inventoryApi = useApi('/inventory')

  const records = useMemo(() => (recordsApi.data || []).filter((r) => String(r.petId) === String(petId) && !r.archived)
    .sort((a, b) => (b.dateIso || '').localeCompare(a.dateIso || '')), [recordsApi.data, petId])

  const [sel, setSel] = useState(null)
  const current = sel === 'new' ? null : (sel != null ? records.find((r) => String(r.id) === String(sel)) : records[0]) || null

  const [form, setForm] = useState(null)
  useEffect(() => {
    setForm({
      dateIso: current ? (isIso(current.dateIso) ? current.dateIso.slice(0, 10) : todayIso()) : todayIso(),
      diagnosis: current?.diagnosis || '',
      symptoms: current?.symptoms || [],
      prescriptions: current?.prescriptions?.length ? current.prescriptions.map((r) => ({ ...emptyRx(), ...r })) : [emptyRx()],
      followupValue: current?.followupValue ?? '',
      followupUnit: current?.followupUnit || 'week',
      lineItems: current?.lineItems || {},
    })
  }, [current?.id, sel]) // eslint-disable-line react-hooks/exhaustive-deps

  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  if (!form) return null
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  const drugs = (drugsApi.data || []).filter((d) => !d.archived)
  const servicesCatalog = (servicesApi.data || []).filter((s) => !s.archived).map((s) => ({ id: s.id, name: s.name, price: s.defaultPrice || 0, category: s.category }))
  const inventoryCatalog = ((inventoryApi.data && inventoryApi.data.items) || []).filter((it) => !it.archived).map((it) => ({ id: it.id, name: it.name, price: it.unitPrice || 0 }))

  function toggleSymptom(id) {
    set('symptoms', form.symptoms.includes(id) ? form.symptoms.filter((x) => x !== id) : [...form.symptoms, id])
  }
  const setRx = (i, k, v) => set('prescriptions', form.prescriptions.map((r, idx) => idx === i ? { ...r, [k]: v } : r))
  const addRx = () => set('prescriptions', [...form.prescriptions, emptyRx()])
  const removeRx = (i) => set('prescriptions', form.prescriptions.filter((_, idx) => idx !== i).length ? form.prescriptions.filter((_, idx) => idx !== i) : [emptyRx()])

  async function save() {
    setSaving(true); setErr('')
    try {
      const body = {
        petId: parseInt(petId, 10) || petId,
        dateIso: form.dateIso || todayIso(),
        diagnosis: form.diagnosis || null,
        symptoms: form.symptoms,
        prescriptions: form.prescriptions.filter((r) => r.drugId).map((r) => ({
          drugId: parseInt(r.drugId, 10) || r.drugId, dosage: r.dosage || '', frequency: r.frequency || '', duration: r.duration || '', note: r.note || '',
        })),
        followupValue: form.followupValue === '' ? null : Number(form.followupValue),
        followupUnit: form.followupUnit,
        lineItems: form.lineItems,
      }
      const saved = current ? await api.put(`/medical-records/${current.id}`, body) : await api.post('/medical-records', body)
      await recordsApi.reload()
      setSel(saved.id)
    } catch (e) { setErr(e.message) } finally { setSaving(false) }
  }
  async function remove() {
    if (!current || !window.confirm('Delete this record?')) return
    setErr('')
    try { await api.del(`/medical-records/${current.id}`) } catch (e) { return setErr(e.message) }
    setSel(null); recordsApi.reload()
  }

  const symptoms = (symptomsApi.data || []).filter((s) => !s.archived)

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_260px]">
      <Card className="p-5">
        <div data-tour="im-date" className="mb-4 flex flex-wrap items-end gap-3">
          <Field label="Visit date" className="w-44"><Input type="date" value={form.dateIso} onChange={(e) => set('dateIso', e.target.value)} /></Field>
          <Button variant="ghost" size="sm" icon={Plus} onClick={() => setSel('new')} className="mb-0.5">New</Button>
        </div>

        {recordsApi.loading ? <Spinner /> : recordsApi.error ? <LoadError error={recordsApi.error} onRetry={recordsApi.reload} /> : (
          <div className="space-y-6">
            {/* Symptoms */}
            <div data-tour="im-symptoms">
              <Title>Symptoms</Title>
              <div className="flex flex-wrap gap-1.5">
                {symptoms.length === 0 && <span className="text-caption text-ink-450">{t('No symptoms defined.')}</span>}
                {symptoms.map((s) => {
                  const on = form.symptoms.includes(s.id)
                  return (
                    <button key={s.id} type="button" onClick={() => toggleSymptom(s.id)}
                      className={`h-8 rounded-full border px-3 text-sm font-medium transition-colors ${on ? 'border-transparent bg-action-soft text-action-ink' : 'border-line-strong text-ink-600 hover:bg-hover'}`}>
                      {s.name}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Diagnosis */}
            <div data-tour="im-diagnosis"><Field label="Diagnosis"><Textarea rows={3} value={form.diagnosis} onChange={(e) => set('diagnosis', e.target.value)} /></Field></div>

            {/* Prescriptions */}
            <div data-tour="im-prescriptions">
              <div className="mb-3 flex items-center justify-between border-b border-line pb-2">
                <span className="text-caption font-medium uppercase tracking-wide text-ink-450">{t('Prescriptions')}</span>
                <Button variant="ghost" size="sm" icon={Plus} onClick={addRx}>Add</Button>
              </div>
              <div className="space-y-2">
                {form.prescriptions.map((r, i) => (
                  <div key={i} className="grid grid-cols-1 gap-2 rounded-control border border-line p-2 sm:grid-cols-[1.4fr_1fr_1fr_1fr_auto]">
                    <Select value={r.drugId} onChange={(e) => setRx(i, 'drugId', e.target.value)}>
                      <option value="">{t('— Drug —')}</option>
                      {drugs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </Select>
                    <Input placeholder="Dosage" value={r.dosage} onChange={(e) => setRx(i, 'dosage', e.target.value)} />
                    <Input placeholder="Frequency" value={r.frequency} onChange={(e) => setRx(i, 'frequency', e.target.value)} />
                    <Input placeholder="Duration" value={r.duration} onChange={(e) => setRx(i, 'duration', e.target.value)} />
                    <button type="button" onClick={() => removeRx(i)} aria-label={t('Remove')} className="justify-self-center rounded-full p-2 text-ink-450 hover:bg-hover hover:text-sev-severe"><X size={16} /></button>
                  </div>
                ))}
              </div>
            </div>

            {/* Follow-up */}
            <div data-tour="im-followup">
              <Title>Follow-up</Title>
              <div className="flex items-end gap-3">
                <Field label="In"><Input numeric value={form.followupValue} onChange={(e) => set('followupValue', e.target.value)} /></Field>
                <Field label="Unit" className="w-40">
                  <Select value={form.followupUnit} onChange={(e) => set('followupUnit', e.target.value)}>
                    <option value="day">{t('Day(s)')}</option><option value="week">{t('Week(s)')}</option><option value="month">{t('Month(s)')}</option>
                  </Select>
                </Field>
              </div>
            </div>

            {/* Line items */}
            <LineItems label="Services performed" source="services" catalog={servicesCatalog}
              value={form.lineItems.services || []} onChange={(arr) => set('lineItems', { ...form.lineItems, services: arr })} />
            <LineItems label="Consumables used" source="inventory" catalog={inventoryCatalog}
              value={form.lineItems.consumables || []} onChange={(arr) => set('lineItems', { ...form.lineItems, consumables: arr })} />
          </div>
        )}

        {err && <Notice tone="error" className="mt-4">{err}</Notice>}

        {/* Phones: the save bar floats at the bottom so it is reachable from anywhere in a long form. */}
        <div data-tour="im-save" className="sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 mt-6 flex items-center justify-end gap-2 max-lg:rounded-full max-lg:border max-lg:border-line-strong max-lg:bg-[var(--surface-float)] max-lg:ms-auto max-lg:w-fit max-lg:p-1.5 max-lg:shadow-float max-lg:backdrop-blur-xl lg:static">
          {current && <Button variant="ghost" icon={Trash2} onClick={remove} className="me-auto text-sev-severe">Delete</Button>}
          <Button icon={Save} onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save record'}</Button>
        </div>
      </Card>

      <Card data-tour="im-history" className="order-first h-max p-0 lg:order-none">
        <div className="border-b border-line px-4 py-3 text-caption font-medium uppercase tracking-wide text-ink-450">{t('History')}</div>
        {records.length === 0 ? <div className="px-4 py-6 text-caption text-ink-450">{t('No records yet.')}</div> : (
          <ul className="max-h-44 overflow-y-auto overscroll-contain lg:max-h-none">
            {records.map((r) => {
              const active = current && String(current.id) === String(r.id)
              return (
                <li key={r.id}>
                  <button type="button" onClick={() => setSel(r.id)}
                    className={`block w-full border-b border-line px-4 py-2.5 text-start text-sm last:border-b-0 ${active ? 'bg-action-soft text-action-ink' : 'text-ink-600 hover:bg-hover'}`}>
                    <span className="tnum">{isIso(r.dateIso) ? <DateText value={r.dateIso} /> : r.dateIso}</span>
                    {r.diagnosis && <span className="mt-0.5 block truncate text-caption text-ink-450">{r.diagnosis}</span>}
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

function Title({ children }) {
  const { t } = usePrefs()
  return <div className="mb-3 border-b border-line pb-2 text-caption font-medium uppercase tracking-wide text-ink-450">{typeof children === 'string' ? t(children) : children}</div>
}
