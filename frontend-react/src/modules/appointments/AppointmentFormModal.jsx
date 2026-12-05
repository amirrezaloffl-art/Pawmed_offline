import { useMemo, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { api } from '../../lib/api.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { Modal } from '../../components/Modal.jsx'
import { Field, Input, Select } from '../../components/Field.jsx'
import { Button } from '../../components/Button.jsx'
import { Notice } from '../../components/Feedback.jsx'
import { ownerName } from '../../lib/format.js'
import { useTourOnce } from '../../lib/tour.jsx'

export const APPT_TYPES = ['Checkup', 'Vaccination', 'Surgery', 'Grooming', 'Emergency', 'Fluid Therapy']
export const APPT_STATUSES = ['Upcoming', 'Arrived', 'Completed', 'Cancelled', 'No-show']
export const RECURRING = [['', 'Does not repeat'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['quarterly', 'Quarterly'], ['yearly', 'Yearly']]

function splitIso(iso) {
  const d = iso ? new Date(iso) : null
  if (!d || Number.isNaN(d.getTime())) return { date: '', time: '09:00' }
  const pad = (n) => String(n).padStart(2, '0')
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` }
}

/** Create / edit an appointment. pets + owners for the patient picker. */
export function AppointmentFormModal({ open, onClose, onSaved, existing, pets = [], owners = [], defaultDate, defaultPetId }) {
  const { t } = usePrefs()
  const isEdit = !!existing
  useTourOnce('appointment-form', open && !isEdit)
  const init = splitIso(existing?.dateIso || (defaultDate ? `${defaultDate}T09:00:00` : ''))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [form, setForm] = useState({
    petId: existing?.petId || defaultPetId || '', date: init.date, time: init.time,
    durationMinutes: existing?.durationMinutes || 30, type: existing?.type || 'Checkup',
    status: existing?.status || 'Upcoming', reason: existing?.reason || '',
    recurringInterval: existing?.recurringInterval || '',
  })
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  const ownerById = useMemo(() => { const m = {}; owners.forEach((o) => { m[o.id] = o }); return m }, [owners])
  const petOptions = useMemo(() => (pets || []).filter((p) => !p.archived)
    .map((p) => ({ id: p.id, label: `${p.name}${ownerById[p.ownerId] ? ' · ' + ownerName(ownerById[p.ownerId]) : ''}` }))
    .sort((a, b) => a.label.localeCompare(b.label)), [pets, ownerById])

  async function submit(e) {
    e.preventDefault(); setErr('')
    if (!form.petId) return setErr('Choose a patient.')
    if (!form.date) return setErr('Pick a date.')
    setBusy(true)
    try {
      const body = {
        petId: parseInt(form.petId, 10) || form.petId,
        dateIso: `${form.date}T${form.time || '09:00'}:00`,
        durationMinutes: Number(form.durationMinutes) || 30,
        type: form.type || null, status: form.status, reason: form.reason || null,
        recurring: !!form.recurringInterval, recurringInterval: form.recurringInterval || null,
      }
      const saved = isEdit ? await api.put(`/appointments/${existing.id}`, body) : await api.post('/appointments', body)
      onSaved?.(saved)
    } catch (e2) { setErr(e2.message || 'Could not save.') } finally { setBusy(false) }
  }

  async function remove() {
    if (!isEdit || !window.confirm('Delete this appointment?')) return
    setBusy(true); setErr('')
    try { await api.del(`/appointments/${existing.id}`); onSaved?.() }
    catch (e2) { setErr(e2.message || 'Could not delete.') } finally { setBusy(false) }
  }

  return (
    <Modal open={open} onClose={onClose} title={isEdit ? 'Edit appointment' : 'New appointment'}
      footer={<>
        {isEdit && <Button variant="ghost" icon={Trash2} onClick={remove} disabled={busy} className="me-auto text-sev-severe">Delete</Button>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button onClick={submit} disabled={busy}>{busy ? 'Saving…' : isEdit ? 'Save changes' : 'Book appointment'}</Button>
      </>}>
      <form onSubmit={submit} className="space-y-4">
        {err && <Notice tone="error">{t(err)}</Notice>}
        <div data-tour="appointment-form-patient"><Field label="Patient" required>
          <Select value={form.petId} onChange={(e) => set('petId', e.target.value)}>
            <option value="">— {t('Select patient')} —</option>
            {petOptions.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </Select>
        </Field></div>
        <div data-tour="appointment-form-when" className="grid grid-cols-2 gap-3">
          <Field label="Date" required><Input type="date" value={form.date} onChange={(e) => set('date', e.target.value)} /></Field>
          <Field label="Time"><Input type="time" value={form.time} onChange={(e) => set('time', e.target.value)} /></Field>
          <Field label="Type">
            <Select value={form.type} onChange={(e) => set('type', e.target.value)}>
              {APPT_TYPES.map((v) => <option key={v} value={v}>{t(v)}</option>)}
            </Select>
          </Field>
          <Field label="Duration" unit="min">
            <Select value={form.durationMinutes} onChange={(e) => set('durationMinutes', e.target.value)}>
              {[15, 20, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m}</option>)}
            </Select>
          </Field>
          <Field label="Status">
            <Select value={form.status} onChange={(e) => set('status', e.target.value)}>
              {APPT_STATUSES.map((s) => <option key={s} value={s}>{t(s)}</option>)}
            </Select>
          </Field>
          <Field label="Repeats">
            <Select value={form.recurringInterval} onChange={(e) => set('recurringInterval', e.target.value)}>
              {RECURRING.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Reason / notes"><Input value={form.reason} onChange={(e) => set('reason', e.target.value)} placeholder="Optional" /></Field>
      </form>
    </Modal>
  )
}
