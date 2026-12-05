import { useMemo, useState } from 'react'
import { RotateCcw, Trash2, Trash as TrashIcon } from 'lucide-react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { useCurrentUser } from '../../lib/user.jsx'
import { usePageMeta } from '../../shell/crumbs.jsx'
import { PageHeader, LoadError } from '../../components/PageHeader.jsx'
import { Card } from '../../components/Card.jsx'
import { SegmentedControl } from '../../components/Field.jsx'
import { Button } from '../../components/Button.jsx'
import { EmptyState, Notice, Spinner } from '../../components/Feedback.jsx'
import { DateText } from '../../components/DateText.jsx'
import { fmtToman, speciesLabel } from '../../lib/format.js'

// Each kind: how to fetch its archived rows, its restore/permanent bases, and a label.
const KINDS = {
  patients: {
    label: 'Patients', list: '/pets?archived=true', base: '/pets',
    fromInventory: false, primary: (r) => r.name, meta: (r) => speciesLabel(r.species),
  },
  appointments: {
    label: 'Appointments', list: '/appointments?archived=true', base: '/appointments',
    primary: (r) => r.type || 'Visit', meta: (r) => r.dateIso ? <DateText value={r.dateIso} /> : '—',
  },
  invoices: {
    label: 'Invoices', list: '/invoices?archived=true', base: '/invoices',
    primary: (r) => r.invoiceNumber, meta: (r) => fmtToman(r.grandTotal),
  },
  estimates: {
    label: 'Estimates', list: '/estimates?archived=true', base: '/estimates',
    primary: (r) => r.number, meta: (r) => fmtToman(r.grandTotal),
  },
  inventory: {
    label: 'Inventory', list: '/inventory', base: '/inventory/items', pick: (d) => (d?.items || []),
    primary: (r) => r.name, meta: (r) => fmtToman(r.unitPrice),
  },
  orders: {
    label: 'Pet shop', list: '/petshop/orders?archived=true', base: '/petshop/orders',
    primary: (r) => r.customerName || '—', meta: (r) => r.dateIso ? <DateText value={r.dateIso} /> : '—',
  },
  vaccines: {
    label: 'Vaccinations', list: '/vaccines?archived=true', base: '/vaccines',
    primary: (r) => r.name, meta: (r) => r.dateGivenIso ? <DateText value={r.dateGivenIso} /> : '—',
  },
}
const ORDER = ['patients', 'appointments', 'invoices', 'estimates', 'inventory', 'orders', 'vaccines']

export default function Trash() {
  usePageMeta('Trash', [{ label: 'Trash' }])
  const { t } = usePrefs()
  const { can } = useCurrentUser()
  const [kind, setKind] = useState('patients')
  const cfg = KINDS[kind]
  const feed = useApi(cfg.list)
  const [busy, setBusy] = useState(null)
  const [err, setErr] = useState('')

  const rows = useMemo(() => {
    const raw = cfg.pick ? cfg.pick(feed.data) : (feed.data || [])
    return raw.filter((r) => r.archived)
  }, [feed.data, cfg])

  async function restore(r) {
    setBusy(r.id); setErr('')
    try { await api.post(`${cfg.base}/${r.id}/restore`) } catch (e) { setErr(e.message) }
    try { await feed.reload() } finally { setBusy(null) }
  }
  async function purge(r) {
    if (!window.confirm(t('Permanently delete this? This cannot be undone.'))) return
    setBusy(r.id); setErr('')
    try { await api.del(`${cfg.base}/${r.id}/permanent`) } catch (e) { setErr(e.message) }
    try { await feed.reload() } finally { setBusy(null) }
  }

  return (
    <div className="anim-fade">
      <PageHeader title="Trash" subtitle="Restore archived records, or delete them for good" />

      <div className="mb-4 overflow-x-auto" data-tour="trash-kinds">
        <SegmentedControl value={kind} onChange={(k) => { setKind(k); setErr('') }} label="Type" size="sm"
          items={ORDER.map((k) => ({ value: k, label: KINDS[k].label }))} />
      </div>
      {err && <Notice tone="error" className="mb-4">{err}</Notice>}

      <Card className="p-0" data-tour="trash-list">
        {feed.loading ? <Spinner /> : feed.error ? <LoadError error={feed.error} onRetry={feed.reload} /> : rows.length === 0 ? (
          <EmptyState icon={TrashIcon} title="Nothing here." hint="Archived records show up here so you can restore them." />
        ) : (
          <ul>
            {rows.map((r) => (
              <li key={r.id} className="flex items-center gap-3 border-b border-line px-5 py-3 last:border-b-0">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-medium text-ink-900">{cfg.primary(r)}</span>
                  <span className="block truncate text-caption text-ink-450">{cfg.meta(r)}</span>
                </span>
                <Button variant="secondary" size="sm" icon={RotateCcw} disabled={busy === r.id} onClick={() => restore(r)}>{t('Restore')}</Button>
                {can('purge') && (
                  <button type="button" onClick={() => purge(r)} disabled={busy === r.id} aria-label={t('Delete permanently')}
                    className="rounded-full p-2 text-ink-450 hover:bg-hover hover:text-sev-severe disabled:opacity-50"><Trash2 size={16} /></button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
