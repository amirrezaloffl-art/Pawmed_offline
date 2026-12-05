import { useState } from 'react'
import { api } from '../../lib/api.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { Modal } from '../../components/Modal.jsx'
import { Field, Input, Select, Textarea, SegmentedControl } from '../../components/Field.jsx'
import { Button } from '../../components/Button.jsx'
import { Notice } from '../../components/Feedback.jsx'
import { ownerName } from '../../lib/format.js'
import { useTourOnce } from '../../lib/tour.jsx'

const SPECIES = ['dog', 'cat', 'rabbit', 'bird', 'horse', 'other']
const BEHAVIORS = ['calm', 'normal', 'aggressive']

/** Create / edit a patient. owners: existing owners list for the picker. */
export function PatientFormModal({ open, onClose, onSaved, existing, owners = [] }) {
  const { t, phone } = usePrefs()
  const isEdit = !!existing
  useTourOnce('patient-form', open && !isEdit)
  const [ownerMode, setOwnerMode] = useState(isEdit && existing.ownerId ? 'existing' : 'new')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [made, setMade] = useState([]) // owners created by this modal (not yet in the `owners` prop)
  const [pet, setPet] = useState(() => ({
    name: existing?.name || '', species: existing?.species || 'cat', breed: existing?.breed || '',
    sex: existing?.sex || '', birthDateIso: existing?.birthDateIso || '',
    ageYears: existing?.ageYears ?? '', ageMonths: existing?.ageMonths ?? '',
    weightKg: existing?.weightKg ?? '', neutered: !!existing?.neutered, surgeryHistory: !!existing?.surgeryHistory,
    behavior: existing?.behavior || '', microchipId: existing?.microchipId || '',
    ownerId: existing?.ownerId || '',
  }))
  const [newOwner, setNewOwner] = useState({ firstName: '', lastName: '', phone: '', email: '' })

  const set = (k, v) => setPet((p) => ({ ...p, [k]: v }))

  async function submit(e) {
    e.preventDefault()
    setErr('')
    if (!pet.name.trim()) return setErr('Patient name is required.')
    if (ownerMode === 'existing' && !pet.ownerId) return setErr('Choose an owner, or add a new one.')
    if (ownerMode === 'new' && !newOwner.firstName.trim() && !newOwner.lastName.trim()) return setErr('Owner name is required.')
    /* messages resolved by t() at render */
    setBusy(true)
    try {
      let ownerId = pet.ownerId
      if (ownerMode === 'new') {
        const o = await api.post('/owners', {
          firstName: newOwner.firstName.trim() || null, lastName: newOwner.lastName.trim() || null,
          phone: newOwner.phone.trim() || null, email: newOwner.email.trim() || null,
        })
        ownerId = o.id
        // keep the new owner if the pet save fails, so a retry doesn't create a duplicate
        setMade((m) => [...m, o]); setPet((p) => ({ ...p, ownerId: o.id })); setOwnerMode('existing')
      }
      const body = {
        name: pet.name.trim(), species: pet.species, breed: pet.breed || null, sex: pet.sex || null,
        birthDateIso: pet.birthDateIso || null,
        ageYears: pet.ageYears === '' ? null : Number(pet.ageYears),
        ageMonths: pet.ageMonths === '' ? null : Number(pet.ageMonths),
        weightKg: pet.weightKg === '' ? null : String(pet.weightKg),
        neutered: !!pet.neutered, surgeryHistory: !!pet.surgeryHistory,
        behavior: pet.behavior || null, microchipId: pet.microchipId || null,
        ownerId: parseInt(ownerId, 10) || ownerId,
      }
      const saved = isEdit ? await api.put(`/pets/${existing.id}`, body) : await api.post('/pets', body)
      onSaved?.(saved)
    } catch (e2) {
      setErr(e2.message || 'Could not save.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} size="lg" title={isEdit ? `Edit ${existing.name}` : 'Add a patient'}
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button onClick={submit} disabled={busy}>{busy ? 'Saving…' : isEdit ? 'Save changes' : 'Add patient'}</Button>
      </>}>
      <form onSubmit={submit} className="space-y-5">
        {err && <Notice tone="error">{t(err)}</Notice>}

        {/* Owner */}
        <section data-tour="form-owner">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-caption font-medium uppercase tracking-wide text-ink-450">{t('Owner')}</h3>
            <SegmentedControl size="sm" value={ownerMode} onChange={setOwnerMode}
              items={[{ value: 'existing', label: 'Existing' }, { value: 'new', label: 'New' }]} />
          </div>
          {ownerMode === 'existing' ? (
            <Field label="Owner">
              <Select value={pet.ownerId} onChange={(e) => set('ownerId', e.target.value)}>
                <option value="">— {t('Select owner')} —</option>
                {[...owners, ...made].map((o) => <option key={o.id} value={o.id}>{ownerName(o)}{o.phone ? ` · ${phone(o.phone)}` : ''}</option>)}
              </Select>
            </Field>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Field label="First name" required><Input value={newOwner.firstName} onChange={(e) => setNewOwner((o) => ({ ...o, firstName: e.target.value }))} /></Field>
              <Field label="Last name"><Input value={newOwner.lastName} onChange={(e) => setNewOwner((o) => ({ ...o, lastName: e.target.value }))} /></Field>
              <Field label="Phone"><Input value={newOwner.phone} onChange={(e) => setNewOwner((o) => ({ ...o, phone: e.target.value }))} dir="ltr" inputMode="tel" /></Field>
              <Field label="Email"><Input value={newOwner.email} onChange={(e) => setNewOwner((o) => ({ ...o, email: e.target.value }))} /></Field>
            </div>
          )}
        </section>

        {/* Patient */}
        <section data-tour="form-patient">
          <h3 className="mb-2 text-caption font-medium uppercase tracking-wide text-ink-450">{t('Patient')}</h3>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Name" required><Input value={pet.name} onChange={(e) => set('name', e.target.value)} autoFocus /></Field>
            <Field label="Species">
              <Select value={pet.species} onChange={(e) => set('species', e.target.value)}>
                {SPECIES.map((s) => <option key={s} value={s}>{t(s[0].toUpperCase() + s.slice(1))}</option>)}
              </Select>
            </Field>
            <Field label="Breed"><Input value={pet.breed} onChange={(e) => set('breed', e.target.value)} /></Field>
            <Field label="Sex">
              <Select value={pet.sex} onChange={(e) => set('sex', e.target.value)}>
                <option value="">—</option><option value="M">{t('Male')}</option><option value="F">{t('Female')}</option>
              </Select>
            </Field>
            <Field label="Age (years)"><Input numeric value={pet.ageYears} onChange={(e) => set('ageYears', e.target.value)} /></Field>
            <Field label="Age (months)"><Input numeric value={pet.ageMonths} onChange={(e) => set('ageMonths', e.target.value)} /></Field>
            <Field label="Birth date"><Input type="date" value={pet.birthDateIso ? String(pet.birthDateIso).slice(0, 10) : ''} onChange={(e) => set('birthDateIso', e.target.value)} /></Field>
            <Field label="Weight" unit="kg"><Input numeric value={pet.weightKg} onChange={(e) => set('weightKg', e.target.value)} /></Field>
            <Field label="Behavior">
              <Select value={pet.behavior} onChange={(e) => set('behavior', e.target.value)}>
                <option value="">—</option>{BEHAVIORS.map((b) => <option key={b} value={b}>{t(b[0].toUpperCase() + b.slice(1))}</option>)}
              </Select>
            </Field>
            <Field label="Microchip ID"><Input value={pet.microchipId} onChange={(e) => set('microchipId', e.target.value)} /></Field>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {[['neutered', 'Neutered / spayed'], ['surgeryHistory', 'Prior surgery']].map(([k, l]) => (
              <button key={k} type="button" onClick={() => set(k, !pet[k])}
                className={`h-8 rounded-full border px-3 text-sm font-medium transition-colors ${pet[k] ? 'border-transparent bg-action-soft text-action-ink' : 'border-line-strong text-ink-600 hover:bg-hover'}`}>
                {t(l)}
              </button>
            ))}
          </div>
        </section>
      </form>
    </Modal>
  )
}
