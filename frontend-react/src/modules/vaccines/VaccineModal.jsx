import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { api } from '../../lib/api.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { Modal } from '../../components/Modal.jsx'
import { Button } from '../../components/Button.jsx'
import { Field, Input, Textarea } from '../../components/Field.jsx'

const isIso = (s) => /^\d{4}-\d{2}-\d{2}/.test(s || '')
const clip = (s) => (isIso(s) ? String(s).slice(0, 10) : '')
const empty = { name: '', batchNumber: '', dateGivenIso: '', nextDueIso: '', administeredBy: '', notes: '' }

export function VaccineModal({ open, petId, vaccine, onClose, onSaved }) {
  const { t } = usePrefs()
  const editing = !!vaccine
  const [form, setForm] = useState(empty)
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  useEffect(() => {
    if (!open) return
    setForm(vaccine ? {
      name: vaccine.name || '', batchNumber: vaccine.batchNumber || '',
      dateGivenIso: clip(vaccine.dateGivenIso), nextDueIso: clip(vaccine.nextDueIso),
      administeredBy: vaccine.administeredBy || '', notes: vaccine.notes || '',
    } : empty)
  }, [open, vaccine])

  async function save() {
    if (!form.name.trim()) return
    setSaving(true)
    try {
      const body = {
        petId: parseInt(petId, 10) || petId,
        name: form.name.trim(),
        batchNumber: form.batchNumber.trim() || null,
        dateGivenIso: form.dateGivenIso || null,
        nextDueIso: form.nextDueIso || null,
        administeredBy: form.administeredBy.trim() || null,
        notes: form.notes.trim() || null,
      }
      const saved = editing ? await api.put(`/vaccines/${vaccine.id}`, body) : await api.post('/vaccines', body)
      onSaved?.(saved)
    } finally { setSaving(false) }
  }

  async function remove() {
    if (!editing || !window.confirm(t('Delete this vaccination?'))) return
    setSaving(true)
    try { await api.del(`/vaccines/${vaccine.id}`); onSaved?.() } finally { setSaving(false) }
  }

  return (
    <Modal open={open} onClose={onClose} title={editing ? 'Edit vaccination' : 'Add vaccination'}
      footer={<>
        {editing && <Button variant="ghost" icon={Trash2} onClick={remove} disabled={saving} className="me-auto text-sev-severe">Delete</Button>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button onClick={save} disabled={saving || !form.name.trim()}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Add vaccination'}</Button>
      </>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Vaccine" required className="sm:col-span-2"><Input autoFocus value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Rabies, DHPP" /></Field>
        <Field label="Date given"><Input type="date" value={form.dateGivenIso} onChange={(e) => set('dateGivenIso', e.target.value)} /></Field>
        <Field label="Next due"><Input type="date" value={form.nextDueIso} onChange={(e) => set('nextDueIso', e.target.value)} /></Field>
        <Field label="Batch number"><Input value={form.batchNumber} onChange={(e) => set('batchNumber', e.target.value)} /></Field>
        <Field label="Administered by"><Input value={form.administeredBy} onChange={(e) => set('administeredBy', e.target.value)} /></Field>
        <Field label="Notes" className="sm:col-span-2"><Textarea rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
      </div>
    </Modal>
  )
}
