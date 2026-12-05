import { useMemo, useState } from 'react'
import { Plus, Search, ShoppingBag } from 'lucide-react'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { usePageMeta } from '../../shell/crumbs.jsx'
import { PageHeader, LoadError } from '../../components/PageHeader.jsx'
import { Button } from '../../components/Button.jsx'
import { Card } from '../../components/Card.jsx'
import { Input, SegmentedControl } from '../../components/Field.jsx'
import { DataTable } from '../../components/DataTable.jsx'
import { EmptyState, Spinner } from '../../components/Feedback.jsx'
import { DateText } from '../../components/DateText.jsx'
import { PhoneText } from '../../components/PhoneText.jsx'
import { fmtToman } from '../../lib/format.js'
import { PetShopOrderModal } from './PetShopOrderModal.jsx'

const num = (v) => Number(v) || 0
const orderTotal = (o) => (o.products || []).reduce((s, l) => s + num(l.sellPrice) * num(l.qty), 0) + num(o.shipping) - num(o.discount)
const orderItems = (o) => (o.products || []).reduce((s, l) => s + num(l.qty), 0)

function Pill({ on, onLabel, offLabel, tone }) {
  const tint = on ? tone : { color: 'var(--ink-450)', bg: 'var(--surface-sunken)' }
  return <span className="inline-flex h-6 items-center rounded-full px-2.5 text-caption font-medium" style={{ color: tint.color, background: tint.bg }}>{on ? onLabel : offLabel}</span>
}

export default function PetShop() {
  usePageMeta('Pet shop', [{ label: 'Departments' }, { label: 'Pet shop' }])
  const { t, plural, digits } = usePrefs()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const [editing, setEditing] = useState(null) // order | 'new'

  const orders = useApi('/petshop/orders')

  const rows = useMemo(() => {
    let list = (orders.data || []).filter((o) => !o.archived).map((o) => ({ ...o, _total: orderTotal(o), _items: orderItems(o) }))
    if (filter === 'unpaid') list = list.filter((o) => !o.paid)
    else if (filter === 'unshipped') list = list.filter((o) => !o.shipped)
    else if (filter === 'paid') list = list.filter((o) => o.paid)
    const s = q.trim().toLowerCase()
    if (s) list = list.filter((o) => [o.customerName, o.phone, o.pet, ...(o.products || []).map((p) => p.name)]
      .some((v) => String(v || '').toLowerCase().includes(s)))
    return list.sort((a, b) => (b.dateIso || '').localeCompare(a.dateIso || '') || b.id - a.id)
  }, [orders.data, q, filter])

  const totals = useMemo(() => {
    const active = (orders.data || []).filter((o) => !o.archived)
    return {
      revenue: active.reduce((s, o) => s + orderTotal(o), 0),
      unpaid: active.filter((o) => !o.paid).length,
    }
  }, [orders.data])

  return (
    <div className="anim-fade">
      <PageHeader title="Pet shop"
        subtitle={orders.data ? `${plural(rows.length, 'order', 'orders')} · ${fmtToman(totals.revenue)} ${t('in sales')}${totals.unpaid ? ` · ${plural(totals.unpaid, 'unpaid', 'unpaid')}` : ''}` : ' '}
        actions={<Button icon={Plus} onClick={() => setEditing('new')}>New order</Button>} />

      <Card className="p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <div data-tour="shop-search" className="relative w-full max-w-xs">
            <Search size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-450" aria-hidden />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search customer, phone or product" className="ps-9" aria-label={t('Search orders')} />
          </div>
          <div data-tour="shop-filter"><SegmentedControl value={filter} onChange={setFilter} label="Filter orders" size="sm"
            items={[{ value: 'all', label: 'All' }, { value: 'unpaid', label: 'Unpaid' }, { value: 'unshipped', label: 'To ship' }, { value: 'paid', label: 'Paid' }]} /></div>
        </div>
        <div data-tour="shop-table" className="p-2">
          {orders.loading ? <Spinner /> : orders.error ? <LoadError error={orders.error} onRetry={orders.reload} /> : (
            <DataTable
              dim={orders.refreshing}
              rows={rows}
              onRowClick={(o) => setEditing(o)}
              rowLabel={(o) => o.customerName}
              empty={q || filter !== 'all'
                ? <EmptyState title="No orders match that filter." />
                : <EmptyState icon={ShoppingBag} title="No orders yet." hint="Record a shop order to track sales, products and profit."
                    action={<Button icon={Plus} onClick={() => setEditing('new')}>New order</Button>} />}
              initialSort={{ key: 'dateIso', dir: 'desc' }}
              columns={[
                { key: 'dateIso', label: 'Date', sortValue: (o) => o.dateIso, render: (o) => <DateText value={o.dateIso} /> },
                { key: 'customerName', label: 'Customer', primary: true,
                  render: (o) => <div><div className="text-ink-900">{o.customerName || '—'}</div>{o.phone && <div className="text-caption text-ink-450 tnum"><PhoneText value={o.phone} /></div>}</div> },
                { key: '_items', label: 'Items', align: 'right', render: (o) => digits(o._items) },
                { key: '_total', label: 'Total', unit: 'T', align: 'right', sortValue: (o) => o._total, render: (o) => fmtToman(o._total) },
                { key: 'paid', label: 'Payment', sortable: false, render: (o) => <Pill on={o.paid} onLabel={t('Paid')} offLabel={t('Unpaid')} tone={{ color: 'var(--sev-normal)', bg: 'rgba(92, 194, 142, 0.15)' }} /> },
                { key: 'shipped', label: 'Shipping', sortable: false, render: (o) => <Pill on={o.shipped} onLabel={t('Shipped')} offLabel={t('Pending')} tone={{ color: 'var(--action-ink)', bg: 'var(--info-bg)' }} /> },
              ]}
            />
          )}
        </div>
      </Card>

      {editing && (
        <PetShopOrderModal open order={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)} onSaved={() => { setEditing(null); orders.reload() }} />
      )}
    </div>
  )
}
