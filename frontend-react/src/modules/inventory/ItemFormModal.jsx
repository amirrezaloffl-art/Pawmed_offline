import { useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { Modal } from '../../components/Modal.jsx'
import { Button } from '../../components/Button.jsx'
import { Notice } from '../../components/Feedback.jsx'
import { Field, Input, Select } from '../../components/Field.jsx'
import { StockHistory } from './StockHistory.jsx'
import { BranchStock, TransferModal } from './TransferModal.jsx'
import { RecordHistory } from '../activity/AuditTrail.jsx'

const isIso = (s) => /^\d{4}-\d{2}-\d{2}/.test(s || '')
const empty = { name: '', categoryId: '', drugId: '', quantity: '', unitPrice: '', supplier: '', expiryIso: '', unitCost: '', reorderLevel: '', reorderQty: '' }

export function ItemFormModal({ open, item, categories, drugs, onClose, onSaved }) {
  const { t } = usePrefs()
  const editing = !!item
  const [form, setForm] = useState(empty)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const [transfer, setTransfer] = useState(false)
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  useEffect(() => {
    if (!open) return
    setForm(item ? {
      name: item.name || '', categoryId: item.categoryId ? String(item.categoryId) : '', drugId: item.drugId ? String(item.drugId) : '',
      quantity: item.quantity != null ? String(item.quantity) : '', unitPrice: item.unitPrice != null ? String(item.unitPrice) : '',
      supplier: item.supplier || '', expiryIso: isIso(item.expiryIso) ? item.expiryIso.slice(0, 10) : '',
      unitCost: item.unitCost != null ? String(item.unitCost) : '', reorderLevel: item.reorderLevel != null ? String(item.reorderLevel) : '', reorderQty: item.reorderQty != null ? String(item.reorderQty) : '',
    } : empty)
    setErr('')
  }, [open, item])

  async function save() {
    if (!form.name.trim()) return
    setSaving(true); setErr('')
    try {
      const body = {
        name: form.name.trim(),
        categoryId: form.categoryId ? parseInt(form.categoryId, 10) : null,
        drugId: form.drugId ? parseInt(form.drugId, 10) : null,
        quantity: parseInt(form.quantity, 10) || 0,
        unitPrice: parseInt(form.unitPrice, 10) || 0,
        supplier: form.supplier.trim() || null,
        expiryIso: form.expiryIso || null,
        unitCost: form.unitCost === '' ? null : parseInt(form.unitCost, 10) || 0,
        reorderLevel: form.reorderLevel === '' ? null : parseInt(form.reorderLevel, 10) || 0,
        reorderQty: form.reorderQty === '' ? null : parseInt(form.reorderQty, 10) || 0,
      }
      // Only send the quantity when it was edited, so sales made while the form was open aren't undone.
      if (editing && body.quantity === (item.quantity || 0)) delete body.quantity
      const saved = editing ? await api.put(`/inventory/items/${item.id}`, body) : await api.post('/inventory/items', body)
      onSaved?.(saved)
    } catch (e) { setErr(e.message) } finally { setSaving(false) }
  }

  return (
    <Modal open={open} onClose={onClose} title={editing ? 'Edit item' : 'Add inventory item'}
      footer={<>
        {editing && <span className="me-auto"><RecordHistory table="inventory_items" rowId={item.id} size="md" /></span>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button onClick={save} disabled={saving || !form.name.trim()}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Add item'}</Button>
      </>}>
      <div className="space-y-4">
        <Field label="Name" required><Input autoFocus value={form.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Category">
            <Select value={form.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
              <option value="">— {t('Uncategorised')} —</option>
              {(categories || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Linked drug" hint="Optional — links to the drug catalogue">
            <Select value={form.drugId} onChange={(e) => set('drugId', e.target.value)}>
              <option value="">— {t('None')} —</option>
              {(drugs || []).filter((d) => !d.archived).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
          </Field>
          <Field label="Quantity in stock"><Input numeric value={form.quantity} onChange={(e) => set('quantity', e.target.value)} placeholder="0" /></Field>
          <Field label="Unit price" unit="Toman"><Input numeric value={form.unitPrice} onChange={(e) => set('unitPrice', e.target.value)} placeholder="0" /></Field>
          <Field label="Supplier"><Input value={form.supplier} onChange={(e) => set('supplier', e.target.value)} /></Field>
          <Field label="Expiry date"><Input type="date" value={form.expiryIso} onChange={(e) => set('expiryIso', e.target.value)} /></Field>
          <Field label="Purchase cost" unit="Toman" hint="Updated automatically when stock is received"><Input numeric noStepper value={form.unitCost} onChange={(e) => set('unitCost', e.target.value)} placeholder="—" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Reorder at" hint="Blank = clinic default"><Input numeric noStepper value={form.reorderLevel} onChange={(e) => set('reorderLevel', e.target.value)} placeholder="—" /></Field>
            <Field label="Order qty"><Input numeric noStepper value={form.reorderQty} onChange={(e) => set('reorderQty', e.target.value)} placeholder="—" /></Field>
          </div>
        </div>
        {editing && <BranchStock item={item} onTransfer={() => setTransfer(true)} />}
        {editing && <StockHistory itemId={item.id} />}
        {err && <Notice tone="error">{err}</Notice>}
      </div>
      {transfer && <TransferModal open items={[item]} initialItemId={item.id} onClose={() => setTransfer(false)} onSaved={() => { setTransfer(false); onSaved?.() }} />}
    </Modal>
  )
}
