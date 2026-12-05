import { useMemo, useState } from 'react'
import { Plus, Search, Package, Tag, Trash2, ShoppingCart, ArrowLeftRight } from 'lucide-react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { usePageMeta } from '../../shell/crumbs.jsx'
import { PageHeader, LoadError } from '../../components/PageHeader.jsx'
import { Button } from '../../components/Button.jsx'
import { Card } from '../../components/Card.jsx'
import { Input, Select } from '../../components/Field.jsx'
import { Modal } from '../../components/Modal.jsx'
import { DataTable } from '../../components/DataTable.jsx'
import { EmptyState, Spinner } from '../../components/Feedback.jsx'
import { DateText } from '../../components/DateText.jsx'
import { fmtToman } from '../../lib/format.js'
import { useBranches } from '../../lib/branch.jsx'
import { ItemFormModal } from './ItemFormModal.jsx'
import { TransferModal } from './TransferModal.jsx'

const DAY = 86400000
const daysUntil = (iso) => { if (!iso) return null; const d = new Date(iso); return Number.isNaN(d.getTime()) ? null : Math.round((d - new Date()) / DAY) }

export default function InventoryList() {
  usePageMeta('Inventory', [{ label: 'Inventory' }])
  const { t, plural, digits } = usePrefs()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('all')
  const [editing, setEditing] = useState(null) // item | 'new'
  const [manageCats, setManageCats] = useState(false)
  const [transferring, setTransferring] = useState(false)
  const { multi } = useBranches()

  const inventory = useApi('/inventory')
  const drugs = useApi('/drugs')
  const settings = useApi('/settings')

  const items = inventory.data?.items || []
  const categories = inventory.data?.categories || []
  const catById = useMemo(() => { const m = {}; categories.forEach((c) => { m[c.id] = c.name }); return m }, [categories])
  const lowStock = settings.data?.lowStockThreshold ?? 5
  const expiryDays = settings.data?.expiryAlertDays ?? 30

  const rows = useMemo(() => {
    let list = items.filter((it) => !it.archived).map((it) => ({ ...it, _cat: catById[it.categoryId] || '—' }))
    if (cat !== 'all') list = list.filter((it) => String(it.categoryId) === String(cat))
    const s = q.trim().toLowerCase()
    if (s) list = list.filter((it) => [it.name, it._cat, it.supplier].some((v) => String(v || '').toLowerCase().includes(s)))
    return list
  }, [items, catById, q, cat])

  const alerts = useMemo(() => {
    const active = items.filter((it) => !it.archived)
    return {
      low: active.filter((it) => (it.quantity || 0) <= lowStock).length,
      expiring: active.filter((it) => { const d = daysUntil(it.expiryIso); return d != null && d <= expiryDays }).length,
    }
  }, [items, lowStock, expiryDays])

  const loading = inventory.loading || settings.loading
  const subtitle = inventory.data
    ? `${plural(rows.length, 'item', 'items')}${alerts.low ? ` · ${plural(alerts.low, 'low on stock', 'low on stock')}` : ''}${alerts.expiring ? ` · ${plural(alerts.expiring, 'expiring soon', 'expiring soon')}` : ''}`
    : ' '

  return (
    <div className="anim-fade">
      <PageHeader title="Inventory" subtitle={subtitle}
        actions={<>
          <Button variant="ghost" icon={Tag} onClick={() => setManageCats(true)}>Categories</Button>
          <Button variant="secondary" icon={ShoppingCart} to="/purchasing">Purchasing</Button>
          {multi && <Button variant="secondary" icon={ArrowLeftRight} onClick={() => setTransferring(true)}>Transfer stock</Button>}
          <Button icon={Plus} onClick={() => setEditing('new')}>Add item</Button>
        </>} />

      <Card className="p-0">
        <div data-tour="inventory-filters" className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <div className="relative w-full max-w-xs">
            <Search size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-450" aria-hidden />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search item or supplier" className="ps-9" aria-label={t('Search inventory')} />
          </div>
          <div className="w-48">
            <Select value={cat} onChange={(e) => setCat(e.target.value)} aria-label={t('Filter by category')}>
              <option value="all">{t('All categories')}</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
        </div>
        <div data-tour="inventory-table" className="p-2">
          {loading ? <Spinner /> : inventory.error ? <LoadError error={inventory.error} onRetry={inventory.reload} /> : (
            <DataTable
              dim={inventory.refreshing}
              rows={rows}
              onRowClick={(it) => setEditing(it)}
              empty={q || cat !== 'all'
                ? <EmptyState title="No items match that filter." />
                : <EmptyState icon={Package} title="No inventory items yet." hint="Add items to track stock, pricing and expiry."
                    action={<Button icon={Plus} onClick={() => setEditing('new')}>Add item</Button>} />}
              initialSort={{ key: 'name', dir: 'asc' }}
              columns={[
                { key: 'name', label: 'Item', primary: true, render: (r) => r.name },
                { key: '_cat', label: 'Category', render: (r) => r._cat },
                { key: 'quantity', label: 'In stock', align: 'right', sortValue: (r) => r.quantity || 0,
                  render: (r) => (
                    <span className="inline-flex flex-wrap items-center gap-x-1.5">
                      {(r.quantity || 0) <= lowStock
                        ? <span className="inline-flex items-center gap-1.5 text-sev-moderate"><span className="tnum">{digits(r.quantity || 0)}</span><span className="rounded-full bg-[rgba(239,139,80,0.15)] px-1.5 text-micro font-medium">{t('Low')}</span></span>
                        : <span className="tnum">{digits(r.quantity)}</span>}
                      {multi && r.totalQuantity != null && r.totalQuantity !== r.quantity && <span className="text-micro text-ink-450 tnum">{t('of {n} total', { n: digits(r.totalQuantity) })}</span>}
                    </span>) },
                { key: 'unitPrice', label: 'Unit price', unit: 'T', align: 'right', sortValue: (r) => r.unitPrice || 0, render: (r) => fmtToman(r.unitPrice) },
                { key: 'supplier', label: 'Supplier', render: (r) => r.supplier || '—' },
                { key: 'expiryIso', label: 'Expiry', sortValue: (r) => r.expiryIso || '', render: (r) => <ExpiryCell iso={r.expiryIso} days={expiryDays} /> },
              ]}
            />
          )}
        </div>
      </Card>

      {editing && (
        <ItemFormModal open item={editing === 'new' ? null : editing} categories={categories} drugs={drugs.data}
          onClose={() => setEditing(null)} onSaved={() => { setEditing(null); inventory.reload() }} />
      )}
      {transferring && (
        <TransferModal open items={items.filter((it) => !it.archived)}
          onClose={() => setTransferring(false)} onSaved={() => { setTransferring(false); inventory.reload() }} />
      )}
      {manageCats && (
        <CategoriesModal open categories={categories} onClose={() => setManageCats(false)} onChanged={() => inventory.reload()} />
      )}
    </div>
  )
}

function ExpiryCell({ iso, days }) {
  const { t } = usePrefs()
  if (!iso) return <span className="text-ink-300">—</span>
  const d = daysUntil(iso)
  const soon = d != null && d <= days
  const past = d != null && d < 0
  return (
    <span className={`tnum ${past ? 'text-sev-severe' : soon ? 'text-sev-moderate' : 'text-ink-600'}`}>
      <DateText value={iso} />{past && <span className="ms-1 text-micro">{t('Expired')}</span>}
    </span>
  )
}

function CategoriesModal({ open, categories, onClose, onChanged }) {
  const { t } = usePrefs()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  async function add() {
    if (!name.trim()) return
    setBusy(true)
    try { await api.post('/inventory/categories', { name: name.trim() }); setName(''); onChanged?.() } finally { setBusy(false) }
  }
  async function remove(c) {
    if (!window.confirm(t('Delete category “{name}”?', { name: c.name }))) return
    await api.del(`/inventory/categories/${c.id}`); onChanged?.()
  }

  return (
    <Modal open={open} onClose={onClose} title="Inventory categories" size="sm"
      footer={<Button variant="ghost" onClick={onClose}>Done</Button>}>
      <div className="space-y-3">
        <div className="flex gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category name"
            onKeyDown={(e) => { if (e.key === 'Enter') add() }} />
          <Button icon={Plus} onClick={add} disabled={busy || !name.trim()}>Add</Button>
        </div>
        {categories.length === 0 ? (
          <div className="rounded-control border border-line bg-sunken px-3 py-2 text-caption text-ink-450">{t('No categories yet.')}</div>
        ) : (
          <ul className="overflow-hidden rounded-control border border-line">
            {categories.map((c) => (
              <li key={c.id} className="flex items-center justify-between border-b border-line px-3 py-2 last:border-b-0">
                <span className="text-sm text-ink-900">{c.name}</span>
                <button type="button" onClick={() => remove(c)} aria-label={`Delete ${c.name}`} className="rounded-full p-1.5 text-ink-450 hover:bg-hover hover:text-sev-severe"><Trash2 size={15} /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  )
}
