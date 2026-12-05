import { useEffect, useMemo, useState } from 'react'
import { FileCheck2, Trash2 } from 'lucide-react'
import { api } from '../../lib/api.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { Modal } from '../../components/Modal.jsx'
import { Button } from '../../components/Button.jsx'
import { Notice } from '../../components/Feedback.jsx'
import { Field, Input, Select, Textarea } from '../../components/Field.jsx'
import { LineItems } from '../departments/LineItems.jsx'
import { fmtToman, speciesLabel, ownerName } from '../../lib/format.js'

const pad = (n) => String(n).padStart(2, '0')
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const isIso = (s) => /^\d{4}-\d{2}-\d{2}/.test(s || '')
const STATUSES = ['draft', 'approved', 'declined']
const split = (items = []) => ({ services: items.filter((l) => l.type === 'service'), consumables: items.filter((l) => l.type !== 'service') })

export function EstimateModal({ open, estimate, pets, owners, services, inventory, onClose, onSaved, onConverted }) {
  const { t } = usePrefs()
  const editing = !!estimate
  const converted = estimate?.status === 'converted'
  const [petId, setPetId] = useState('')
  const [dateIso, setDateIso] = useState(todayIso())
  const [svc, setSvc] = useState([])
  const [cons, setCons] = useState([])
  const [discountType, setDiscountType] = useState('')
  const [discountValue, setDiscountValue] = useState('')
  const [status, setStatus] = useState('draft')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!open) return
    const s = split(estimate?.lineItems)
    setPetId(estimate ? String(estimate.petId) : '')
    setDateIso(estimate ? (isIso(estimate.dateIso) ? estimate.dateIso.slice(0, 10) : todayIso()) : todayIso())
    setSvc(s.services); setCons(s.consumables)
    setDiscountType(estimate?.discountType || '')
    setDiscountValue(estimate?.discountValue ? String(estimate.discountValue) : '')
    setStatus(estimate?.status || 'draft')
    setNotes(estimate?.notes || '')
    setErr('')
  }, [open, estimate])

  const petOptions = useMemo(() => {
    const byId = {}; (owners || []).forEach((o) => { byId[o.id] = o })
    return (pets || []).filter((p) => !p.archived).map((p) => ({ id: p.id, ownerId: p.ownerId, label: `${p.name} · ${speciesLabel(p.species)}${byId[p.ownerId] ? ` · ${ownerName(byId[p.ownerId])}` : ''}` }))
  }, [pets, owners])
  const servicesCatalog = useMemo(() => (services || []).filter((s) => !s.archived).map((s) => ({ id: s.id, name: s.name, price: s.defaultPrice || 0, category: s.category })), [services])
  const inventoryCatalog = useMemo(() => ((inventory && inventory.items) || []).filter((it) => !it.archived).map((it) => ({ id: it.id, name: it.name, price: it.unitPrice || 0 })), [inventory])

  const lineItems = [...svc, ...cons]
  const subtotal = lineItems.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0), 0)
  const dv = Number(discountValue) || 0
  const discountAmount = discountType === 'percent' ? Math.round(subtotal * dv / 100) : discountType === 'fixed' ? dv : 0
  const grandTotal = Math.max(0, subtotal - discountAmount)

  function body() {
    const pet = petOptions.find((p) => String(p.id) === String(petId))
    return {
      petId: parseInt(petId, 10), ownerId: pet?.ownerId ?? null, dateIso: dateIso || todayIso(),
      lineItems: lineItems.map((l) => ({ type: l.type === 'service' ? 'service' : 'drug', refId: l.refId ?? null, name: l.name, qty: Number(l.qty) || 1, unitPrice: Number(l.unitPrice) || 0 })),
      discount: { type: discountType || null, value: dv }, grandTotal, notes: notes.trim() || null, status,
    }
  }

  async function save() {
    if (!petId) return
    setBusy('save'); setErr('')
    try {
      const saved = editing ? await api.put(`/estimates/${estimate.id}`, body()) : await api.post('/estimates', body())
      onSaved?.(saved)
    } catch (e) { setErr(e.message) } finally { setBusy('') }
  }
  async function convert() {
    if (!editing || !window.confirm(t('Convert this estimate to an invoice?'))) return
    setBusy('convert'); setErr('')
    try {
      if (petId) await api.put(`/estimates/${estimate.id}`, body())  // persist latest edits first
      await api.post(`/estimates/${estimate.id}/convert`)
      onConverted?.()
    } catch (e) { setErr(e.message) } finally { setBusy('') }
  }
  async function remove() {
    if (!editing || !window.confirm(t('Delete this estimate?'))) return
    setBusy('del'); setErr('')
    try { await api.del(`/estimates/${estimate.id}`); onSaved?.() } catch (e) { setErr(e.message) } finally { setBusy('') }
  }

  return (
    <Modal open={open} onClose={onClose} size="lg" title={editing ? (estimate.number || 'Estimate') : 'New estimate'}
      footer={<>
        {editing && <Button variant="ghost" icon={Trash2} onClick={remove} disabled={!!busy} className="me-auto text-sev-severe">{t('Delete')}</Button>}
        {editing && !converted && <Button variant="secondary" icon={FileCheck2} onClick={convert} disabled={!!busy || !petId}>{busy === 'convert' ? t('Converting…') : t('Convert to invoice')}</Button>}
        <Button variant="ghost" onClick={onClose}>{t('Cancel')}</Button>
        {!converted && <Button onClick={save} disabled={!!busy || !petId}>{busy === 'save' ? t('Saving…') : editing ? t('Save changes') : t('Create estimate')}</Button>}
      </>}>
      <div className="space-y-5">
        <div className="flex flex-wrap gap-3">
          <Field label="Patient" required className="min-w-[240px] flex-1">
            <Select value={petId} onChange={(e) => setPetId(e.target.value)} disabled={converted}>
              <option value="">— {t('Select patient')} —</option>
              {petOptions.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </Select>
          </Field>
          <Field label="Date" className="w-40"><Input type="date" value={dateIso} onChange={(e) => setDateIso(e.target.value)} disabled={converted} /></Field>
          <Field label="Status" className="w-40">
            <Select value={status} onChange={(e) => setStatus(e.target.value)} disabled={converted}>
              {STATUSES.map((s) => <option key={s} value={s}>{t('est.' + s)}</option>)}
              {converted && <option value="converted">{t('est.converted')}</option>}
            </Select>
          </Field>
        </div>

        <LineItems label="Services" source="services" catalog={servicesCatalog} value={svc} onChange={setSvc} />
        <LineItems label="Products & consumables" source="inventory" catalog={inventoryCatalog} value={cons} onChange={setCons} />

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Discount">
            <div className="flex gap-2">
              <Select value={discountType} onChange={(e) => setDiscountType(e.target.value)} className="max-w-[130px]" disabled={converted}>
                <option value="">{t('None')}</option>
                <option value="fixed">{t('Fixed (T)')}</option>
                <option value="percent">{t('Percent (%)')}</option>
              </Select>
              <Input numeric value={discountValue} disabled={!discountType || converted} onChange={(e) => setDiscountValue(e.target.value)} placeholder="0" />
            </div>
          </Field>
          <Field label="Notes"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} disabled={converted} /></Field>
        </div>

        <div className="rounded-control border border-line bg-sunken p-4">
          <div className="flex items-center justify-between py-1 text-sm"><span className="text-ink-450">{t('Subtotal')}</span><span className="tnum">{fmtToman(subtotal)}</span></div>
          {discountAmount > 0 && <div className="flex items-center justify-between py-1 text-sm"><span className="text-ink-450">{t('Discount')}</span><span className="tnum">− {fmtToman(discountAmount)}</span></div>}
          <div className="flex items-center justify-between py-1 text-base font-semibold"><span className="text-ink-450">{t('Grand total')}</span><span className="tnum text-ink-900">{fmtToman(grandTotal)}</span></div>
          {converted && <div className="mt-1 text-end text-caption text-sev-normal">{t('Converted to an invoice')}</div>}
        </div>
        {err && <Notice tone="error">{err}</Notice>}
      </div>
    </Modal>
  )
}
