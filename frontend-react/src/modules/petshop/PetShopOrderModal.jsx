import { useEffect, useState } from 'react'
import { Plus, X, Trash2 } from 'lucide-react'
import { api } from '../../lib/api.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { Modal } from '../../components/Modal.jsx'
import { Button } from '../../components/Button.jsx'
import { Notice } from '../../components/Feedback.jsx'
import { Field, Input, Textarea } from '../../components/Field.jsx'
import { fmtToman } from '../../lib/format.js'
import { useTourOnce } from '../../lib/tour.jsx'

const pad = (n) => String(n).padStart(2, '0')
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const nowTime = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}` }
const isIso = (s) => /^\d{4}-\d{2}-\d{2}/.test(s || '')
const emptyLine = () => ({ name: '', qty: 1, costPrice: '', sellPrice: '' })
const num = (v) => Number(v) || 0

/** Product line shape: { name, qty, costPrice, sellPrice } — matches the Appavet data. */
export function PetShopOrderModal({ open, order, onClose, onSaved }) {
  const { t } = usePrefs()
  const editing = !!order
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  useTourOnce('shop-order-form', open && !editing)

  useEffect(() => {
    if (!open) return
    setForm({
      customerName: order?.customerName || '', phone: order?.phone || '', email: order?.email || '',
      address: order?.address || '', pet: order?.pet || '',
      dateIso: order ? (isIso(order.dateIso) ? order.dateIso.slice(0, 10) : todayIso()) : todayIso(),
      time: order?.time || nowTime(),
      products: order?.products?.length ? order.products.map((p) => ({ ...emptyLine(), ...p })) : [emptyLine()],
      shipping: order?.shipping ? String(order.shipping) : '',
      discount: order?.discount ? String(order.discount) : '',
      loss: order?.loss ? String(order.loss) : '',
      wholesale: !!order?.wholesale, paid: !!order?.paid, shipped: !!order?.shipped,
      notes: order?.notes || '',
    })
  }, [open, order])

  if (!form) return null
  const setLine = (i, k, v) => set('products', form.products.map((l, idx) => idx === i ? { ...l, [k]: v } : l))
  const addLine = () => set('products', [...form.products, emptyLine()])
  const removeLine = (i) => { const next = form.products.filter((_, idx) => idx !== i); set('products', next.length ? next : [emptyLine()]) }

  const lines = form.products
  const subtotal = lines.reduce((s, l) => s + num(l.sellPrice) * num(l.qty), 0)
  const shipping = num(form.shipping), discount = num(form.discount), loss = num(form.loss)
  const total = subtotal + shipping - discount
  const profit = lines.reduce((s, l) => s + (num(l.sellPrice) - num(l.costPrice)) * num(l.qty), 0) - discount - loss

  async function save() {
    if (!form.customerName.trim()) return
    setSaving(true); setErr('')
    try {
      const body = {
        customerName: form.customerName.trim(),
        phone: form.phone.trim() || null, email: form.email.trim() || null,
        address: form.address.trim() || null, pet: form.pet.trim() || null,
        dateIso: form.dateIso || todayIso(), time: form.time || null,
        products: lines.filter((l) => l.name.trim() && num(l.qty) > 0)
          .map((l) => ({ name: l.name.trim(), qty: num(l.qty), costPrice: num(l.costPrice), sellPrice: num(l.sellPrice) })),
        shipping, discount, loss,
        wholesale: form.wholesale, paid: form.paid, shipped: form.shipped,
        notes: form.notes.trim() || null,
      }
      const saved = editing ? await api.put(`/petshop/orders/${order.id}`, body) : await api.post('/petshop/orders', body)
      onSaved?.(saved)
    } catch (e) { setErr(e.message) } finally { setSaving(false) }
  }

  async function remove() {
    if (!editing || !window.confirm(t('Delete this order?'))) return
    setSaving(true); setErr('')
    try { await api.del(`/petshop/orders/${order.id}`); onSaved?.() } catch (e) { setErr(e.message) } finally { setSaving(false) }
  }

  return (
    <Modal open={open} onClose={onClose} size="lg" title={editing ? 'Edit order' : 'New order'}
      footer={<>
        {editing && <Button variant="ghost" icon={Trash2} onClick={remove} disabled={saving} className="me-auto text-sev-severe">Delete</Button>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button onClick={save} disabled={saving || !form.customerName.trim()}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create order'}</Button>
      </>}>
      <div className="space-y-5">
        {/* Customer */}
        <section data-tour="shop-customer">
          <h3 className="mb-2 text-caption font-medium uppercase tracking-wide text-ink-450">{t('Customer')}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" required><Input autoFocus value={form.customerName} onChange={(e) => set('customerName', e.target.value)} /></Field>
            <Field label="Phone"><Input value={form.phone} onChange={(e) => set('phone', e.target.value)} dir="ltr" inputMode="tel" /></Field>
            <Field label="Email"><Input value={form.email} onChange={(e) => set('email', e.target.value)} /></Field>
            <Field label="Pet"><Input value={form.pet} onChange={(e) => set('pet', e.target.value)} placeholder="Optional" /></Field>
            <Field label="Address" className="sm:col-span-2"><Input value={form.address} onChange={(e) => set('address', e.target.value)} /></Field>
            <Field label="Date"><Input type="date" value={form.dateIso} onChange={(e) => set('dateIso', e.target.value)} /></Field>
            <Field label="Time"><Input type="time" value={form.time} onChange={(e) => set('time', e.target.value)} /></Field>
          </div>
        </section>

        {/* Products */}
        <section data-tour="shop-products">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-caption font-medium uppercase tracking-wide text-ink-450">{t('Products')}</h3>
            <Button variant="ghost" size="sm" icon={Plus} onClick={addLine}>Add product</Button>
          </div>
          <div className="overflow-hidden rounded-control border border-line">
            <div className="hidden grid-cols-[1fr_60px_92px_92px_92px_36px] items-center gap-2 bg-sunken px-3 py-1.5 text-micro font-medium uppercase text-ink-450 sm:grid">
              <span>{t('Product')}</span><span className="text-end">{t('Qty')}</span><span className="text-end">{t('Cost')}</span><span className="text-end">{t('Sell')}</span><span className="text-end">{t('Line')}</span><span />
            </div>
            {lines.map((l, i) => (
              // Phones: name + remove on top, then Qty / Cost / Sell with their own labels, then the line total.
              <div key={i} className="grid grid-cols-[1fr_1fr_1fr_36px] items-center gap-2 border-t border-line px-3 py-2 first:border-t-0 sm:grid-cols-[1fr_60px_92px_92px_92px_36px] sm:py-1.5 sm:first:border-t">
                <Input value={l.name} onChange={(e) => setLine(i, 'name', e.target.value)} placeholder="Product name" aria-label={t('Product')} className="col-span-3 h-9 sm:col-span-1 sm:h-8" />
                {[['qty', 'Qty', undefined], ['costPrice', 'Cost', '0'], ['sellPrice', 'Sell', '0']].map(([k, lbl, ph]) => (
                  <label key={k} className="order-2 flex min-w-0 flex-col gap-0.5 sm:order-none">
                    <span className="text-micro text-ink-450 sm:hidden">{t(lbl)}</span>
                    <Input numeric noStepper value={l[k]} onChange={(e) => setLine(i, k, e.target.value)} aria-label={t(lbl)} className="h-9 text-end sm:h-8" placeholder={ph} />
                  </label>
                ))}
                <span className="order-3 col-span-4 text-end text-sm text-ink-900 tnum sm:order-none sm:col-span-1">
                  <span className="me-1 text-caption text-ink-450 sm:hidden">{t('Line')}</span>{fmtToman(num(l.sellPrice) * num(l.qty))}
                </span>
                <button type="button" onClick={() => removeLine(i)} aria-label={t('Remove')} className="order-1 justify-self-center rounded-full p-1.5 text-ink-450 hover:bg-hover hover:text-sev-severe sm:order-none"><X size={15} /></button>
              </div>
            ))}
          </div>
        </section>

        {/* Adjustments + toggles */}
        <div data-tour="shop-adjust" className="grid gap-3 sm:grid-cols-3">
          <Field label="Shipping" unit="Toman"><Input numeric value={form.shipping} onChange={(e) => set('shipping', e.target.value)} placeholder="0" /></Field>
          <Field label="Discount" unit="Toman"><Input numeric value={form.discount} onChange={(e) => set('discount', e.target.value)} placeholder="0" /></Field>
          <Field label="Loss / write-off" unit="Toman"><Input numeric value={form.loss} onChange={(e) => set('loss', e.target.value)} placeholder="0" /></Field>
        </div>

        <div data-tour="shop-status" className="flex flex-wrap gap-2">
          {[['wholesale', 'Wholesale'], ['paid', 'Paid'], ['shipped', 'Shipped']].map(([k, label]) => (
            <button key={k} type="button" onClick={() => set(k, !form[k])}
              className={`h-8 rounded-full border px-3 text-sm font-medium transition-colors ${form[k] ? 'border-transparent bg-action-soft text-action-ink' : 'border-line-strong text-ink-600 hover:bg-hover'}`}>
              {t(label)}
            </button>
          ))}
        </div>

        <Field label="Notes"><Textarea rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} /></Field>

        {/* Totals */}
        <div data-tour="shop-totals" className="rounded-control border border-line bg-sunken p-4">
          <Row label={t('Subtotal')} value={fmtToman(subtotal)} />
          {shipping > 0 && <Row label={t('Shipping')} value={`+ ${fmtToman(shipping)}`} />}
          {discount > 0 && <Row label={t('Discount')} value={`− ${fmtToman(discount)}`} />}
          <Row label={t('Total')} value={fmtToman(total)} strong />
          <Row label={t('Profit')} value={fmtToman(profit)} tone={profit >= 0 ? 'var(--sev-normal)' : 'var(--sev-severe)'} />
        </div>
        {err && <Notice tone="error">{err}</Notice>}
      </div>
    </Modal>
  )
}

function Row({ label, value, strong, tone }) {
  return (
    <div className="flex items-center justify-between py-1 text-sm">
      <span className="text-ink-450">{label}</span>
      <span className={`tnum ${strong ? 'text-base font-semibold' : ''}`} style={{ color: tone || 'var(--ink-900)' }}>{value}</span>
    </div>
  )
}
