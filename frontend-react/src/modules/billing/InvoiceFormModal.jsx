import { useEffect, useMemo, useState } from 'react'
import { Printer } from 'lucide-react'
import { api } from '../../lib/api.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { Modal } from '../../components/Modal.jsx'
import { Button } from '../../components/Button.jsx'
import { Notice } from '../../components/Feedback.jsx'
import { Field, Input, Select } from '../../components/Field.jsx'
import { LineItems } from '../departments/LineItems.jsx'
import { fmtToman, speciesLabel, ownerName } from '../../lib/format.js'
import { InvoicePrint } from './InvoicePrint.jsx'
import { InvoicePayments, METHODS } from './InvoicePayments.jsx'
import { useCurrentUser } from '../../lib/user.jsx'
import { RecordHistory } from '../activity/AuditTrail.jsx'
import { useTourOnce } from '../../lib/tour.jsx'

const pad = (n) => String(n).padStart(2, '0')
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const isIso = (s) => /^\d{4}-\d{2}-\d{2}/.test(s || '')

/** Split stored line items back into the two editors by type. */
const splitItems = (items = []) => ({
  services: items.filter((l) => l.type === 'service'),
  consumables: items.filter((l) => l.type !== 'service'),
})

export function InvoiceFormModal({ open, invoice, pets, owners, services, inventory, settings, onClose, onSaved, onPaymentsChanged, defaultPetId }) {
  const { t } = usePrefs()
  const { displayName } = useCurrentUser()
  const editing = !!invoice
  useTourOnce('invoice-form', open && !editing)
  const printPet = editing ? (pets || []).find((p) => String(p.id) === String(invoice.petId)) : null
  const printOwner = editing ? (owners || []).find((o) => String(o.id) === String(invoice.ownerId)) : null
  const [petId, setPetId] = useState('')
  const [dateIso, setDateIso] = useState(todayIso())
  const [services_, setServices] = useState([])
  const [consumables, setConsumables] = useState([])
  const [discountType, setDiscountType] = useState('')
  const [discountValue, setDiscountValue] = useState('')
  const [amountPaid, setAmountPaid] = useState('')
  const [method, setMethod] = useState('cash')
  const [vet, setVet] = useState('')
  const [paidLive, setPaidLive] = useState(0) // editing: amount paid per the payments ledger
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const [fresh, setFresh] = useState(null) // editing: invoice re-fetched after payments change

  useEffect(() => {
    if (!open) return
    const split = splitItems(invoice?.lineItems)
    setPetId(invoice ? String(invoice.petId) : defaultPetId ? String(defaultPetId) : '')
    setDateIso(invoice ? (isIso(invoice.dateIso) ? invoice.dateIso.slice(0, 10) : todayIso()) : todayIso())
    setServices(split.services)
    setConsumables(split.consumables)
    setDiscountType(invoice?.discountType || '')
    setDiscountValue(invoice?.discountValue ? String(invoice.discountValue) : '')
    setAmountPaid('')
    setMethod('cash')
    setPaidLive(invoice?.amountPaid || 0)
    setVet(invoice ? (invoice.vet || '') : displayName)
    setErr(''); setFresh(null)
  }, [open, invoice]) // eslint-disable-line react-hooks/exhaustive-deps

  const petOptions = useMemo(() => {
    const ownerById = {}; (owners || []).forEach((o) => { ownerById[o.id] = o })
    return (pets || []).filter((p) => !p.archived).map((p) => ({
      id: p.id, ownerId: p.ownerId,
      label: `${p.name} · ${speciesLabel(p.species)}${ownerById[p.ownerId] ? ` · ${ownerName(ownerById[p.ownerId])}` : ''}`,
    }))
  }, [pets, owners])

  const servicesCatalog = useMemo(() => (services || []).filter((s) => !s.archived)
    .map((s) => ({ id: s.id, name: s.name, price: s.defaultPrice || 0, category: s.category })), [services])
  const inventoryCatalog = useMemo(() => ((inventory && inventory.items) || []).filter((it) => !it.archived)
    .map((it) => ({ id: it.id, name: it.name, price: it.unitPrice || 0 })), [inventory])

  const lineItems = [...services_, ...consumables]
  const subtotal = lineItems.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0), 0)
  const dv = Number(discountValue) || 0
  const discountAmount = discountType === 'percent' ? Math.round(subtotal * dv / 100) : discountType === 'fixed' ? dv : 0
  const grandTotal = Math.max(0, subtotal - discountAmount)
  // New invoice: optional payment taken now. Editing: payments are recorded in the ledger panel.
  const paid = editing ? paidLive : (Number(amountPaid) || 0)
  const balance = grandTotal - paid
  const paymentStatus = paid <= 0 ? 'Unpaid' : paid >= grandTotal ? 'Paid' : 'Partial'

  async function save() {
    if (!petId) return
    const pet = petOptions.find((p) => String(p.id) === String(petId))
    setSaving(true); setErr('')
    try {
      const body = {
        petId: parseInt(petId, 10),
        ownerId: pet?.ownerId ?? null,
        dateIso: dateIso || todayIso(),
        lineItems: lineItems.map((l) => ({ type: l.type === 'service' ? 'service' : 'drug', refId: l.refId ?? null, name: l.name, qty: Number(l.qty) || 1, unitPrice: Number(l.unitPrice) || 0 })),
        discount: { type: discountType || null, value: dv },
        grandTotal, paymentStatus, balance, vet: vet.trim() || null,
        ...(editing ? {} : { amountPaid: paid, paymentMethod: method }),
      }
      const saved = editing ? await api.put(`/invoices/${invoice.id}`, body) : await api.post('/invoices', body)
      onSaved?.(saved)
    } catch (e) { setErr(e.message) } finally { setSaving(false) }
  }

  return (
    <Modal open={open} onClose={onClose} size="lg"
      title={editing ? `Invoice ${invoice.invoiceNumber}` : 'New invoice'}
      footer={<>
        {editing && <span className="me-auto flex gap-1"><Button variant="ghost" icon={Printer} onClick={() => window.print()}>{t('Print')}</Button><RecordHistory table="invoices" rowId={invoice.id} size="md" label="History" /></span>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button onClick={save} disabled={saving || !petId}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create invoice'}</Button>
      </>}>
      <div className="space-y-5">
        <div data-tour="billing-patient" className="flex flex-wrap gap-3">
          <Field label="Patient" required className="min-w-[240px] flex-1">
            <Select value={petId} onChange={(e) => setPetId(e.target.value)} disabled={editing}>
              <option value="">— {t('Select patient')} —</option>
              {petOptions.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </Select>
          </Field>
          <Field label="Date" className="w-44"><Input type="date" value={dateIso} onChange={(e) => setDateIso(e.target.value)} /></Field>
        </div>

        <div data-tour="billing-lines" className="space-y-5">
        <LineItems label="Services" source="services" catalog={servicesCatalog} value={services_} onChange={setServices} />
        <LineItems label="Products & consumables" source="inventory" catalog={inventoryCatalog} value={consumables} onChange={setConsumables} />
        </div>

        <div data-tour="billing-payment" className="grid gap-3 sm:grid-cols-2">
          <Field label="Discount">
            <div className="flex gap-2">
              <Select value={discountType} onChange={(e) => setDiscountType(e.target.value)} className="max-w-[130px]">
                <option value="">{t('None')}</option>
                <option value="fixed">{t('Fixed (T)')}</option>
                <option value="percent">{t('Percent (%)')}</option>
              </Select>
              <Input numeric value={discountValue} disabled={!discountType} onChange={(e) => setDiscountValue(e.target.value)} placeholder="0" />
            </div>
          </Field>
          <Field label="Attending vet"><Input value={vet} onChange={(e) => setVet(e.target.value)} /></Field>
          {!editing && <>
            <Field label="Paid now" unit="Toman"><Input numeric value={amountPaid} onChange={(e) => setAmountPaid(e.target.value)} placeholder="0" /></Field>
            <Field label="Payment method">
              <Select value={method} onChange={(e) => setMethod(e.target.value)} disabled={!paid}>
                {METHODS.map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}
              </Select>
            </Field>
          </>}
        </div>

        {editing && (
          <InvoicePayments invoice={{ ...invoice, amountPaid: paidLive }} balance={(fresh || invoice).grandTotal - paidLive}
            onChanged={async () => { const f = await api.get(`/invoices/${invoice.id}`); setFresh(f); setPaidLive(f.amountPaid || 0); onPaymentsChanged?.() }} />
        )}

        <div data-tour="billing-totals" className="rounded-control border border-line bg-sunken p-4">
          <Row label={t('Subtotal')} value={fmtToman(subtotal)} />
          {discountAmount > 0 && <Row label={`${t('Discount')}${discountType === 'percent' ? ` (${dv}%)` : ''}`} value={`− ${fmtToman(discountAmount)}`} />}
          <Row label={t('Grand total')} value={fmtToman(grandTotal)} strong />
          <Row label={t('Paid')} value={fmtToman(paid)} />
          <Row label={t('Balance')} value={fmtToman(balance)} strong tone={balance > 0 ? 'var(--sev-moderate)' : 'var(--sev-normal)'} />
          <div className="mt-1 text-end text-caption text-ink-450">{t('Status')}: {t(paymentStatus)}</div>
        </div>
        {err && <Notice tone="error">{err}</Notice>}
      </div>
      {editing && <InvoicePrint invoice={fresh || invoice} pet={printPet} owner={printOwner} settings={settings} />}
    </Modal>
  )
}

function Row({ label, value, strong, tone }) {
  return (
    <div className="flex items-center justify-between py-1 text-sm">
      <span className="text-ink-450">{label}</span>
      <span className={`tnum ${strong ? 'font-semibold text-base' : ''}`} style={{ color: tone || 'var(--ink-900)' }}>{value}</span>
    </div>
  )
}
