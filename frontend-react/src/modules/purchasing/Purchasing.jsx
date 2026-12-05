import { useEffect, useMemo, useState } from 'react'
import { ClipboardCheck, PackageCheck, Plus, Send, ShoppingCart, Trash2, Truck, X, ArrowLeftRight } from 'lucide-react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { usePageMeta } from '../../shell/crumbs.jsx'
import { fmtToman } from '../../lib/format.js'
import { PageHeader, LoadError } from '../../components/PageHeader.jsx'
import { Card } from '../../components/Card.jsx'
import { Button } from '../../components/Button.jsx'
import { DataTable } from '../../components/DataTable.jsx'
import { Field, Input, Select, SegmentedControl, Textarea } from '../../components/Field.jsx'
import { EmptyState, Notice, Spinner } from '../../components/Feedback.jsx'
import { DateText } from '../../components/DateText.jsx'
import { PhoneText } from '../../components/PhoneText.jsx'
import { Modal } from '../../components/Modal.jsx'
import { useTourOnce } from '../../lib/tour.jsx'
import { useBranches } from '../../lib/branch.jsx'
import { TransferModal } from '../inventory/TransferModal.jsx'

const STATUS = {
  draft: { label: 'Draft', fg: 'var(--ink-450)', bg: 'var(--surface-sunken)' },
  ordered: { label: 'Ordered', fg: 'var(--action-ink)', bg: 'var(--info-bg)' },
  partial: { label: 'Part received', fg: 'var(--sev-mild)', bg: 'var(--warn-bg)' },
  received: { label: 'Received', fg: 'var(--sev-normal)', bg: 'color-mix(in srgb, var(--sev-normal) 15%, transparent)' },
  cancelled: { label: 'Cancelled', fg: 'var(--ink-300)', bg: 'var(--surface-sunken)' },
}
const poTotal = (po) => (po.lines || []).reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.unitCost) || 0), 0)

function Pill({ status }) {
  const { t } = usePrefs()
  const s = STATUS[status] || STATUS.draft
  return <span className="whitespace-nowrap rounded-full px-2 py-0.5 text-micro font-medium" style={{ color: s.fg, background: s.bg }}>{t(s.label)}</span>
}

export default function Purchasing() {
  usePageMeta('Purchasing', [{ label: 'Inventory', to: '/inventory' }, { label: 'Purchasing' }])
  const [tab, setTab] = useState('orders')
  const { multi } = useBranches()
  const [transferring, setTransferring] = useState(false)
  const [editing, setEditing] = useState(null) // po | { new, lines? }
  const [supplierEdit, setSupplierEdit] = useState(null)
  const orders = useApi('/purchase-orders')
  const suppliers = useApi('/suppliers')
  const inventory = useApi('/inventory')
  const transfers = useApi(multi && tab === 'transfers' ? '/stock-transfers' : null)
  const suggestions = useApi(tab === 'reorder' ? '/purchasing/suggestions' : null)
  const supplierById = useMemo(() => Object.fromEntries((suppliers.data || []).map((s) => [s.id, s])), [suppliers.data])
  const items = (inventory.data?.items || []).filter((i) => !i.archived)

  return (
    <div className="anim-fade">
      <PageHeader title="Purchasing" subtitle="Order from suppliers, receive deliveries into stock and count what's on the shelf"
        actions={<>
          {tab === 'suppliers' && <Button icon={Plus} onClick={() => setSupplierEdit('new')}>New supplier</Button>}
          {tab === 'orders' && <Button icon={Plus} onClick={() => setEditing({ new: true })}>New purchase order</Button>}
          {multi && tab === 'transfers' && <Button icon={ArrowLeftRight} onClick={() => setTransferring(true)}>Transfer stock</Button>}
        </>} />
      <div data-tour="purchasing-tabs" className="mb-4 flex"><SegmentedControl value={tab} onChange={setTab} label="Purchasing"
        items={[{ value: 'orders', label: 'Orders' }, { value: 'reorder', label: 'Reorder' }, { value: 'suppliers', label: 'Suppliers' }, { value: 'stocktake', label: 'Stock-take' }, ...(multi ? [{ value: 'transfers', label: 'Transfers' }] : [])]} /></div>

      {tab === 'orders' && (
        <Card className="p-2">
          {orders.loading ? <Spinner /> : orders.error ? <LoadError error={orders.error} onRetry={orders.reload} /> : (
            <DataTable rows={orders.data || []} onRowClick={(po) => setEditing(po)} rowLabel={(po) => po.number} initialSort={{ key: 'id', dir: 'desc' }}
              empty={<EmptyState icon={ShoppingCart} title="No purchase orders yet." hint="Start one here, or from the Reorder tab for items running low." />}
              columns={[
                { key: 'id', label: 'Order', primary: true, sortValue: (r) => r.id, render: (r) => r.number },
                { key: 'supplier', label: 'Supplier', render: (r) => supplierById[r.supplierId]?.name || '—' },
                { key: 'status', label: 'Status', render: (r) => <Pill status={r.status} /> },
                { key: 'lines', label: 'Items', align: 'right', render: (r) => (r.lines || []).length },
                { key: 'total', label: 'Total', align: 'right', sortValue: poTotal, render: (r) => fmtToman(poTotal(r)) },
                { key: 'createdAtIso', label: 'Created', render: (r) => <DateText value={r.createdAtIso} /> },
              ]} />
          )}
        </Card>
      )}

      {tab === 'reorder' && <Reorder suggestions={suggestions} suppliers={suppliers.data || []}
        onCreate={(supplierId, lines) => setEditing({ new: true, supplierId, lines })} />}

      {tab === 'suppliers' && (
        <Card className="p-2">
          {suppliers.loading ? <Spinner /> : (
            <DataTable rows={suppliers.data || []} onRowClick={(s) => setSupplierEdit(s)} initialSort={{ key: 'name', dir: 'asc' }}
              empty={<EmptyState icon={Truck} title="No suppliers yet." action={<Button icon={Plus} onClick={() => setSupplierEdit('new')}>New supplier</Button>} />}
              columns={[
                { key: 'name', label: 'Supplier', primary: true },
                { key: 'contact', label: 'Contact', render: (r) => r.contact || '—' },
                { key: 'phone', label: 'Phone', render: (r) => r.phone ? <PhoneText value={r.phone} /> : '—' },
                { key: 'email', label: 'Email', render: (r) => r.email || '—' },
              ]} />
          )}
        </Card>
      )}

      {tab === 'stocktake' && <StockTake />}

      {multi && tab === 'transfers' && <Transfers transfers={transfers} />}

      {editing && <POModal po={editing.new ? null : editing} seed={editing.new ? editing : null} suppliers={suppliers.data || []} items={items}
        onClose={() => setEditing(null)} onChanged={(po) => { orders.reload(); inventory.reload(); if (po) setEditing(po); else setEditing(null) }} />}
      {transferring && <TransferModal open items={items} onClose={() => setTransferring(false)} onSaved={() => { setTransferring(false); transfers.reload(); inventory.reload() }} />}
      {supplierEdit && <SupplierModal s={supplierEdit === 'new' ? null : supplierEdit} onClose={() => setSupplierEdit(null)}
        onSaved={() => { setSupplierEdit(null); suppliers.reload() }} />}
    </div>
  )
}

function Transfers({ transfers }) {
  const { t, digits } = usePrefs()
  const { name } = useBranches()
  const summary = (r) => (r.lines || []).map((l) => `${l.name} ×${digits(l.qty)}`).join(', ')
  return (
    <Card className="p-2">
      {transfers.loading ? <Spinner /> : transfers.error ? <LoadError error={transfers.error} onRetry={transfers.reload} /> : (
        <DataTable rows={transfers.data || []} rowLabel={(r) => r.number} initialSort={{ key: 'id', dir: 'desc' }}
          empty={<EmptyState icon={ArrowLeftRight} title="No stock transfers yet." hint="Move stock between branches from the Inventory page." />}
          columns={[
            { key: 'id', label: 'Transfer', primary: true, sortValue: (r) => r.id, render: (r) => r.number },
            { key: 'atIso', label: 'Date', render: (r) => <DateText value={r.atIso} /> },
            { key: 'route', label: 'Route', sortValue: (r) => name(r.fromBranchId), render: (r) => <span>{name(r.fromBranchId)} <span className="text-ink-450">{'→'}</span> {name(r.toBranchId)}</span> },
            { key: 'items', label: 'Items', render: (r) => <span className="text-ink-600">{summary(r)}{r.note ? ` · ${r.note}` : ''}</span> },
            { key: 'by', label: 'By', render: (r) => r.by || '—' },
          ]} />
      )}
    </Card>
  )
}

function Reorder({ suggestions, suppliers, onCreate }) {
  const { t, digits } = usePrefs()
  const [sel, setSel] = useState({})
  const rows = suggestions.data || []
  const groups = useMemo(() => {
    const m = {}
    rows.forEach((r) => { const k = r.supplier || ''; (m[k] = m[k] || []).push(r) })
    return Object.entries(m)
  }, [rows])
  if (suggestions.loading) return <Card><Spinner /></Card>
  if (suggestions.error) return <Card><LoadError error={suggestions.error} onRetry={suggestions.reload} /></Card>
  if (!rows.length) return <Card><EmptyState icon={PackageCheck} title="Nothing to reorder." hint="Items at or below their reorder level appear here." /></Card>
  return (
    <div className="space-y-4">
      {groups.map(([sup, list]) => {
        const match = suppliers.find((s) => s.name.trim().toLowerCase() === sup.trim().toLowerCase())
        const chosen = list.filter((r) => sel[r.itemId] !== false)
        return (
          <Card key={sup || '_'} className="p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
              <span className="font-medium text-ink-900">{sup || t('No supplier set')}</span>
              <Button size="sm" icon={ShoppingCart} disabled={!chosen.length}
                onClick={() => onCreate(match?.id || null, chosen.map((r) => ({ itemId: r.itemId, qty: r.suggestedQty, unitCost: r.unitCost })))}>
                {t('Create order ({n})', { n: digits(chosen.length) })}
              </Button>
            </div>
            <ul>
              {list.map((r) => (
                <li key={r.itemId} className="border-b border-line last:border-b-0">
                  <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-hover">
                    <input type="checkbox" className="h-[18px] w-[18px] accent-[var(--action)]" checked={sel[r.itemId] !== false}
                      onChange={(e) => setSel((s) => ({ ...s, [r.itemId]: e.target.checked }))} />
                    <span className="min-w-0 flex-1 truncate text-ink-900">{r.name}</span>
                    <span className="text-caption text-ink-450 tnum">{t('In stock')} <b className={r.quantity <= 0 ? 'text-sev-severe' : 'text-sev-moderate'}>{digits(r.quantity)}</b> / {digits(r.reorderLevel)}</span>
                    <span className="w-24 text-end text-sm text-ink-900 tnum">+{digits(r.suggestedQty)}</span>
                  </label>
                </li>
              ))}
            </ul>
          </Card>
        )
      })}
    </div>
  )
}

function POModal({ po, seed, suppliers, items, onClose, onChanged }) {
  useTourOnce('purchase-order', !po)
  const { t, digits } = usePrefs()
  const editable = !po || po.status === 'draft' || po.status === 'ordered'
  const [f, setF] = useState(() => ({
    supplierId: po?.supplierId ? String(po.supplierId) : seed?.supplierId ? String(seed.supplierId) : '',
    expectedIso: po?.expectedIso || '', notes: po?.notes || '',
    lines: (po?.lines || seed?.lines || []).map((l) => ({ ...l })),
  }))
  const [receiving, setReceiving] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  const itemById = useMemo(() => Object.fromEntries(items.map((i) => [i.id, i])), [items])
  const total = f.lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.unitCost) || 0), 0)

  async function run(fn) {
    setBusy(true); setErr('')
    try { const r = await fn(); onChanged(r) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const body = () => ({ supplierId: f.supplierId ? Number(f.supplierId) : null, expectedIso: f.expectedIso || null, notes: f.notes || null,
    lines: f.lines.map((l) => ({ itemId: Number(l.itemId), qty: Number(l.qty) || 0, unitCost: Number(l.unitCost) || 0, receivedQty: l.receivedQty || 0 })) })
  const save = () => run(() => (po ? api.put(`/purchase-orders/${po.id}`, body()) : api.post('/purchase-orders', body())))

  return (
    <Modal open onClose={onClose} size="lg" title={po ? `${t('Purchase order')} ${po.number}` : 'New purchase order'}
      footer={<>
        {po && (po.status === 'draft' || po.status === 'ordered') && (
          <Button variant="ghost" icon={X} className="me-auto text-sev-severe" onClick={() => { if (window.confirm(t('Cancel this purchase order?'))) run(() => api.post(`/purchase-orders/${po.id}/cancel`)) }}>Cancel order</Button>
        )}
        <Button variant="ghost" onClick={onClose}>Close</Button>
        {editable && <Button variant="secondary" onClick={save} disabled={busy || !f.lines.length}>Save</Button>}
        {po?.status === 'draft' && <Button icon={Send} disabled={busy} onClick={() => run(async () => { await api.put(`/purchase-orders/${po.id}`, body()); return api.post(`/purchase-orders/${po.id}/order`) })}>Mark as ordered</Button>}
        {po && ['ordered', 'partial', 'draft'].includes(po.status) && <Button icon={PackageCheck} onClick={() => setReceiving(true)}>Receive</Button>}
      </>}>
      {po && <div className="mb-3 flex flex-wrap items-center gap-2 text-caption text-ink-450"><Pill status={po.status} />{po.orderedAtIso && <span>{t('Ordered')} <DateText value={po.orderedAtIso} /></span>}{po.createdBy && <span>· {po.createdBy}</span>}</div>}
      <div data-tour="purchasing-po-header" className="grid gap-3 sm:grid-cols-2">
        <Field label="Supplier">
          <Select value={f.supplierId} onChange={(e) => set('supplierId', e.target.value)} disabled={!editable}>
            <option value="">{t('— No supplier —')}</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </Field>
        <Field label="Expected delivery"><Input type="date" value={f.expectedIso} onChange={(e) => set('expectedIso', e.target.value)} disabled={!editable} /></Field>
      </div>

      <div data-tour="purchasing-po-lines" className="mt-4 rounded-control border border-line">
        <div className="hidden grid-cols-[1fr_80px_120px_110px_80px_36px] gap-2 bg-sunken px-3 py-1.5 text-micro font-medium uppercase text-ink-450 sm:grid">
          <span>{t('Item')}</span><span className="text-end">{t('Qty')}</span><span className="text-end">{t('Unit cost')}</span><span className="text-end">{t('Line')}</span><span className="text-end">{t('Received')}</span><span />
        </div>
        {f.lines.map((l, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_36px] items-center gap-2 border-t border-line px-3 py-2 first:border-t-0 sm:grid-cols-[1fr_80px_120px_110px_80px_36px] sm:py-1.5">
            <Select value={String(l.itemId || '')} disabled={!editable} aria-label={t('Item')} className="col-span-2 sm:col-span-1"
              onChange={(e) => { const it = itemById[Number(e.target.value)]; setF((x) => ({ ...x, lines: x.lines.map((y, j) => (j === i ? { ...y, itemId: Number(e.target.value), name: it?.name, unitCost: y.unitCost || it?.unitCost || 0 } : y)) })) }}>
              <option value="">{t('— Select item —')}</option>
              {items.map((it) => <option key={it.id} value={it.id}>{it.name}</option>)}
            </Select>
            {editable
              ? <button type="button" aria-label={t('Remove')} onClick={() => set('lines', f.lines.filter((_, j) => j !== i))} className="justify-self-center rounded-full p-1.5 text-ink-450 hover:bg-hover hover:text-sev-severe sm:order-last"><Trash2 size={14} /></button>
              : <span className="sm:order-last" />}
            <Input numeric noStepper aria-label={t('Qty')} value={l.qty} disabled={!editable} className="h-8 text-end" onChange={(e) => set('lines', f.lines.map((y, j) => (j === i ? { ...y, qty: e.target.value } : y)))} />
            <Input numeric noStepper aria-label={t('Unit cost')} value={l.unitCost} disabled={!editable} className="h-8 text-end" onChange={(e) => set('lines', f.lines.map((y, j) => (j === i ? { ...y, unitCost: e.target.value } : y)))} />
            <span className="text-end text-sm text-ink-900 tnum">{fmtToman((Number(l.qty) || 0) * (Number(l.unitCost) || 0))}</span>
            <span className="text-end text-caption text-ink-450 tnum">{digits(l.receivedQty || 0)}/{digits(l.qty || 0)}</span>
          </div>
        ))}
        {editable && <div className="border-t border-line px-3 py-2"><Button size="sm" variant="ghost" icon={Plus} onClick={() => set('lines', [...f.lines, { itemId: '', qty: 1, unitCost: 0 }])}>Add item</Button></div>}
        <div className="flex justify-between border-t border-line bg-sunken px-3 py-2 text-sm"><span className="text-ink-450">{t('Total')}</span><b className="tnum">{fmtToman(total)}</b></div>
      </div>
      <Field label="Notes" className="mt-3"><Textarea rows={2} value={f.notes} onChange={(e) => set('notes', e.target.value)} disabled={!editable} dir="auto" /></Field>
      {err && <Notice tone="error" className="mt-3">{err}</Notice>}
      {receiving && po && <ReceiveModal po={po} onClose={() => setReceiving(false)} onDone={(r) => { setReceiving(false); onChanged(r) }} />}
    </Modal>
  )
}

function ReceiveModal({ po, onClose, onDone }) {
  const { t, digits } = usePrefs()
  const [lines, setLines] = useState(() => po.lines.map((l) => ({ itemId: l.itemId, name: l.name, qty: Math.max(0, l.qty - (l.receivedQty || 0)), batchNumber: '', expiryIso: '', unitCost: l.unitCost })))
  const [err, setErr] = useState('')
  const set = (i, k, v) => setLines((x) => x.map((y, j) => (j === i ? { ...y, [k]: v } : y)))
  async function go() {
    setErr('')
    try {
      const r = await api.post(`/purchase-orders/${po.id}/receive`, { lines: lines.filter((l) => Number(l.qty) > 0).map((l) => ({ itemId: l.itemId, qty: Number(l.qty), batchNumber: l.batchNumber || null, expiryIso: l.expiryIso || null, unitCost: Number(l.unitCost) || null })) })
      onDone(r)
    } catch (e) { setErr(e.message) }
  }
  return (
    <Modal open onClose={onClose} size="lg" title={`${t('Receive')} ${po.number}`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button icon={PackageCheck} onClick={go} disabled={!lines.some((l) => Number(l.qty) > 0)}>Add to stock</Button></>}>
      <p className="mb-3 text-sm text-ink-450">{t('Enter what actually arrived. Anything left over stays on the order for the next delivery.')}</p>
      <div className="space-y-2">
        {lines.map((l, i) => (
          <div key={l.itemId} className="grid gap-2 rounded-control border border-line p-2 sm:grid-cols-[1fr_90px_140px_150px] sm:items-end">
            <div className="text-sm font-medium text-ink-900 sm:pb-2">{l.name}<span className="block text-caption font-normal text-ink-450">{t('Outstanding')} {digits(po.lines[i].qty - (po.lines[i].receivedQty || 0))}</span></div>
            <Field label="Qty"><Input numeric noStepper value={l.qty} onChange={(e) => set(i, 'qty', e.target.value)} /></Field>
            <Field label="Batch"><Input value={l.batchNumber} onChange={(e) => set(i, 'batchNumber', e.target.value)} dir="ltr" /></Field>
            <Field label="Expiry"><Input type="date" value={l.expiryIso} onChange={(e) => set(i, 'expiryIso', e.target.value)} /></Field>
          </div>
        ))}
      </div>
      {err && <Notice tone="error" className="mt-3">{err}</Notice>}
    </Modal>
  )
}

function SupplierModal({ s, onClose, onSaved }) {
  const [f, setF] = useState({ name: s?.name || '', contact: s?.contact || '', phone: s?.phone || '', email: s?.email || '', address: s?.address || '', notes: s?.notes || '' })
  const [err, setErr] = useState('')
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  async function save() { setErr(''); try { s ? await api.put(`/suppliers/${s.id}`, f) : await api.post('/suppliers', f); onSaved() } catch (e) { setErr(e.message) } }
  async function archive() { await api.del(`/suppliers/${s.id}`); onSaved() }
  return (
    <Modal open onClose={onClose} title={s ? 'Edit supplier' : 'New supplier'}
      footer={<>{s && <Button variant="ghost" icon={Trash2} className="me-auto text-sev-severe" onClick={archive}>Archive</Button>}<Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={!f.name.trim()}>Save</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" required className="sm:col-span-2"><Input value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="Contact person"><Input value={f.contact} onChange={(e) => set('contact', e.target.value)} /></Field>
        <Field label="Phone"><Input value={f.phone} onChange={(e) => set('phone', e.target.value)} dir="ltr" inputMode="tel" /></Field>
        <Field label="Email" className="sm:col-span-2"><Input value={f.email} onChange={(e) => set('email', e.target.value)} dir="ltr" inputMode="email" /></Field>
        <Field label="Address" className="sm:col-span-2"><Textarea rows={2} value={f.address} onChange={(e) => set('address', e.target.value)} dir="auto" /></Field>
        <Field label="Notes" className="sm:col-span-2"><Textarea rows={2} value={f.notes} onChange={(e) => set('notes', e.target.value)} dir="auto" /></Field>
      </div>
      {err && <Notice tone="error" className="mt-3">{err}</Notice>}
    </Modal>
  )
}

function StockTake() {
  const { t, digits } = usePrefs()
  const list = useApi('/stock-takes')
  const open = (list.data || []).find((s) => s.status === 'open')
  const [lines, setLines] = useState([])
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [dirty, setDirty] = useState(false)
  useEffect(() => { if (open) { setLines(open.lines.map((l) => ({ ...l }))); setDirty(false) } }, [open?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  async function run(fn) { setBusy(true); setErr(''); try { await fn(); await list.reload(); setDirty(false) } catch (e) { setErr(e.message) } finally { setBusy(false) } }
  const save = () => api.put(`/stock-takes/${open.id}`, { lines: lines.map((l) => ({ itemId: l.itemId, counted: l.counted === '' || l.counted == null ? null : Number(l.counted) })) })
  const shown = lines.filter((l) => !q || l.name.toLowerCase().includes(q.toLowerCase()))
  const counted = lines.filter((l) => l.counted !== '' && l.counted != null)
  const diffs = counted.filter((l) => Number(l.counted) !== Number(l.expected))

  if (list.loading) return <Card><Spinner /></Card>
  if (!open) {
    return (
      <div className="space-y-4">
        <Card><EmptyState icon={ClipboardCheck} title="Count the shelves." hint="A stock-take lists every item with the quantity the system expects. Enter what you count; finalising corrects the stock and logs every difference."
          action={<Button icon={ClipboardCheck} disabled={busy} onClick={() => run(() => api.post('/stock-takes'))}>Start stock-take</Button>} /></Card>
        {(list.data || []).length > 0 && (
          <Card className="p-0">
            <div className="border-b border-line px-4 py-3 text-caption font-medium uppercase tracking-wide text-ink-450">{t('Previous stock-takes')}</div>
            <ul>{list.data.map((s) => {
              const d = (s.lines || []).filter((l) => l.counted != null && Number(l.counted) !== Number(l.expected)).length
              return <li key={s.id} className="flex items-center gap-3 border-b border-line px-4 py-2.5 text-sm last:border-b-0"><span className="text-ink-900"><DateText value={s.finalizedAtIso || s.createdAtIso} /></span><span className="text-ink-450">{s.createdBy}</span><span className="ms-auto text-ink-600">{t('{n} adjusted', { n: digits(d) })}</span></li>
            })}</ul>
          </Card>
        )}
      </div>
    )
  }
  return (
    <Card className="p-0">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find item" aria-label={t('Find item')} className="max-w-xs" />
        <span className="text-sm text-ink-450">{t('{c} of {n} counted · {d} differ', { c: digits(counted.length), n: digits(lines.length), d: digits(diffs.length) })}</span>
        <span className="ms-auto flex gap-2">
          <Button variant="secondary" disabled={busy || !dirty} onClick={() => run(save)}>Save count</Button>
          <Button icon={ClipboardCheck} disabled={busy || !counted.length} onClick={() => { if (window.confirm(t('Finalise? Stock will be set to the counted quantities ({n} differences).', { n: diffs.length }))) run(async () => { await save(); await api.post(`/stock-takes/${open.id}/finalize`) }) }}>Finalise</Button>
        </span>
      </div>
      {err && <Notice tone="error" className="m-3">{err}</Notice>}
      <ul>
        {shown.map((l) => {
          const has = l.counted !== '' && l.counted != null
          const d = has ? Number(l.counted) - Number(l.expected) : 0
          return (
            <li key={l.itemId} className="flex items-center gap-3 border-b border-line px-4 py-2 last:border-b-0">
              <span className="min-w-0 flex-1 truncate text-ink-900">{l.name}</span>
              <span className="w-20 text-end text-caption text-ink-450 tnum">{t('Expected')} {digits(l.expected)}</span>
              <Input numeric noStepper aria-label={`${t('Counted')} ${l.name}`} value={l.counted ?? ''} className="h-8 w-20 text-end"
                onChange={(e) => { setDirty(true); setLines((x) => x.map((y) => (y.itemId === l.itemId ? { ...y, counted: e.target.value } : y))) }} />
              <span className={`w-12 text-end text-sm font-medium tnum ${!has || d === 0 ? 'text-ink-300' : d < 0 ? 'text-sev-severe' : 'text-sev-moderate'}`}>{has ? (d > 0 ? `+${digits(d)}` : digits(d)) : '—'}</span>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
