import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, Search, Receipt } from 'lucide-react'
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
import { fmtToman, ownerName } from '../../lib/format.js'
import { InvoiceFormModal } from './InvoiceFormModal.jsx'
import { useBranchScope, BranchTag } from '../../lib/branch.jsx'
import { EstimatesPane } from './EstimatesPane.jsx'

const STATUS_TONE = {
  Paid: { color: 'var(--sev-normal)', bg: 'rgba(92, 194, 142, 0.15)' },
  Partial: { color: 'var(--sev-moderate)', bg: 'rgba(239, 139, 80, 0.15)' },
  Unpaid: { color: 'var(--sev-severe)', bg: 'var(--danger-bg)' },
}
function StatusBadge({ status }) {
  const { t } = usePrefs()
  const tone = STATUS_TONE[status] || STATUS_TONE.Unpaid
  return <span className="inline-flex h-6 items-center rounded-full px-2.5 text-caption font-medium" style={{ color: tone.color, background: tone.bg }}>{t(status)}</span>
}

export default function BillingList() {
  usePageMeta('Billing', [{ label: 'Billing' }])
  const { t, plural } = usePrefs()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const [view, setView] = useState('invoices') // invoices | estimates
  const [addingEstimate, setAddingEstimate] = useState(false)
  const [editing, setEditing] = useState(null) // invoice object or 'new'
  const adding = params.get('new') === '1'

  const invoices = useApi('/invoices')
  const pets = useApi('/pets')
  const owners = useApi('/owners')
  const services = useApi('/services')
  const inventory = useApi('/inventory')
  const settings = useApi('/settings')

  const petById = useMemo(() => { const m = {}; (pets.data || []).forEach((p) => { m[p.id] = p }); return m }, [pets.data])
  const ownerById = useMemo(() => { const m = {}; (owners.data || []).forEach((o) => { m[o.id] = o }); return m }, [owners.data])

  const scope = useBranchScope()
  const rows = useMemo(() => {
    let list = (invoices.data || []).filter((inv) => !inv.archived && scope.inScope(inv)).map((inv) => ({
      ...inv,
      _pet: petById[inv.petId]?.name || '—',
      _owner: ownerName(ownerById[inv.ownerId]),
    }))
    if (filter !== 'all') list = list.filter((inv) => inv.paymentStatus === filter)
    const s = q.trim().toLowerCase()
    if (s) list = list.filter((inv) => [inv.invoiceNumber, inv._pet, inv._owner].some((v) => String(v || '').toLowerCase().includes(s)))
    return list.sort((a, b) => (b.dateIso || '').localeCompare(a.dateIso || '') || b.id - a.id)
  }, [invoices.data, petById, ownerById, q, filter, scope.inScope])

  const totals = useMemo(() => {
    const active = (invoices.data || []).filter((inv) => !inv.archived && scope.inScope(inv))
    return {
      revenue: active.reduce((s, i) => s + (i.amountPaid || 0), 0),
      outstanding: active.reduce((s, i) => s + Math.max(0, i.balance || 0), 0),
    }
  }, [invoices.data, scope.inScope])

  const loading = invoices.loading || pets.loading || owners.loading
  const openNew = () => { setEditing('new'); setParams({ new: '1' }) }
  const closeModal = () => { setEditing(null); params.delete('new'); params.delete('petId'); params.delete('open'); setParams(params, { replace: true }) }
  // Deep link from search: /billing?open=<invoiceId>
  const openId = params.get('open')
  useEffect(() => {
    if (!openId || !invoices.data) return
    const inv = invoices.data.find((i) => String(i.id) === openId)
    if (!inv) return
    // Don't swap in a fresh object after a reload — it would reset the open modal's unsaved form.
    setEditing((cur) => (cur && cur !== 'new' && cur.id === inv.id ? cur : inv))
    params.delete('open'); setParams(params, { replace: true })
  }, [openId, invoices.data]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="anim-fade">
      <PageHeader title="Billing"
        subtitle={view === 'invoices' && invoices.data ? `${plural(rows.length, 'invoice', 'invoices')} · ${fmtToman(totals.outstanding)} ${t('outstanding')}` : ' '}
        actions={<>
          <SegmentedControl value={view} onChange={setView} label="Billing view" size="sm"
            items={[{ value: 'invoices', label: 'Invoices' }, { value: 'estimates', label: 'Estimates' }]} />
          {view === 'invoices'
            ? <Button icon={Plus} onClick={openNew}>New invoice</Button>
            : <Button icon={Plus} onClick={() => setAddingEstimate(true)}>New estimate</Button>}
        </>} />

      {view === 'estimates' ? (
        <EstimatesPane pets={pets.data} owners={owners.data} services={services.data} inventory={inventory.data}
          adding={addingEstimate} onAddingHandled={() => setAddingEstimate(false)}
          onConverted={() => { setView('invoices'); invoices.reload() }} />
      ) : (
      <Card className="p-0">
        <div data-tour="billing-filters" className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <div className="relative w-full max-w-xs">
            <Search size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-450" aria-hidden />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search invoice, patient or owner" className="ps-9" aria-label={t('Search invoices')} />
          </div>
          <SegmentedControl value={filter} onChange={setFilter} label="Filter by status" size="sm"
            items={[{ value: 'all', label: 'All' }, { value: 'Unpaid', label: 'Unpaid' }, { value: 'Partial', label: 'Partial' }, { value: 'Paid', label: 'Paid' }]} />
          {scope.control}
        </div>
        <div data-tour="billing-table" className="p-2">
          {loading ? <Spinner /> : invoices.error ? <LoadError error={invoices.error} onRetry={invoices.reload} /> : (
            <DataTable
              dim={invoices.refreshing}
              rows={rows}
              onRowClick={(inv) => setEditing(inv)}
              rowLabel={(inv) => inv.invoiceNumber}
              empty={q || filter !== 'all'
                ? <EmptyState title="No invoices match that filter." />
                : <EmptyState icon={Receipt} title="No invoices yet." hint="Create an invoice to bill a patient for services and products."
                    action={<Button icon={Plus} onClick={openNew}>New invoice</Button>} />}
              initialSort={{ key: 'dateIso', dir: 'desc' }}
              columns={[
                { key: 'invoiceNumber', label: 'Invoice', primary: true, render: (r) => <>{r.invoiceNumber}{scope.scope === 'all' && <BranchTag id={r.branchId} />}</> },
                { key: 'dateIso', label: 'Date', sortValue: (r) => r.dateIso, render: (r) => <DateText value={r.dateIso} /> },
                { key: '_pet', label: 'Patient', render: (r) => <div><div className="text-ink-900">{r._pet}</div>{r._owner && <div className="text-caption text-ink-450">{r._owner}</div>}</div> },
                { key: 'grandTotal', label: 'Total', unit: 'T', align: 'right', sortValue: (r) => r.grandTotal, render: (r) => fmtToman(r.grandTotal) },
                { key: 'balance', label: 'Balance', unit: 'T', align: 'right', sortValue: (r) => r.balance, render: (r) => r.balance > 0 ? <span className="text-sev-moderate">{fmtToman(r.balance)}</span> : '—' },
                { key: 'paymentStatus', label: 'Status', render: (r) => <StatusBadge status={r.paymentStatus} /> },
              ]}
            />
          )}
        </div>
      </Card>
      )}

      {view === 'invoices' && (editing || adding) && (
        <InvoiceFormModal open invoice={editing && editing !== 'new' ? editing : null}
          defaultPetId={adding ? params.get('petId') : undefined}
          pets={pets.data} owners={owners.data} services={services.data} inventory={inventory.data} settings={settings.data}
          onClose={closeModal}
          onPaymentsChanged={() => invoices.reload()}
          onSaved={() => { closeModal(); invoices.reload() }} />
      )}
    </div>
  )
}
