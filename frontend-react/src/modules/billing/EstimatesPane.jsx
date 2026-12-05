import { useMemo, useState } from 'react'
import { Search, FileText } from 'lucide-react'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { LoadError } from '../../components/PageHeader.jsx'
import { Card } from '../../components/Card.jsx'
import { Input } from '../../components/Field.jsx'
import { DataTable } from '../../components/DataTable.jsx'
import { EmptyState, Spinner } from '../../components/Feedback.jsx'
import { DateText } from '../../components/DateText.jsx'
import { fmtToman, ownerName } from '../../lib/format.js'
import { EstimateModal } from './EstimateModal.jsx'

const STATUS_TONE = {
  draft: { color: 'var(--ink-600)', bg: 'var(--surface-sunken)' },
  approved: { color: 'var(--sev-normal)', bg: 'rgba(92, 194, 142, 0.15)' },
  declined: { color: 'var(--sev-severe)', bg: 'var(--danger-bg)' },
  converted: { color: 'var(--action-ink)', bg: 'var(--info-bg)' },
}
function StatusBadge({ status }) {
  const { t } = usePrefs()
  const tone = STATUS_TONE[status] || STATUS_TONE.draft
  return <span className="inline-flex h-6 items-center rounded-full px-2.5 text-caption font-medium" style={{ color: tone.color, background: tone.bg }}>{t('est.' + status)}</span>
}

/** open === 'new' opens the create modal; parent controls it via `adding`. */
export function EstimatesPane({ pets, owners, services, inventory, adding, onAddingHandled, onConverted }) {
  const { t } = usePrefs()
  const estimates = useApi('/estimates')
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState(null)

  const petById = useMemo(() => { const m = {}; (pets || []).forEach((p) => { m[p.id] = p }); return m }, [pets])
  const ownerById = useMemo(() => { const m = {}; (owners || []).forEach((o) => { m[o.id] = o }); return m }, [owners])

  const rows = useMemo(() => {
    let list = (estimates.data || []).filter((e) => !e.archived).map((e) => ({
      ...e, _pet: petById[e.petId]?.name || '—', _owner: ownerName(ownerById[e.ownerId]),
    }))
    const s = q.trim().toLowerCase()
    if (s) list = list.filter((e) => [e.number, e._pet, e._owner].some((v) => String(v || '').toLowerCase().includes(s)))
    return list.sort((a, b) => (b.dateIso || '').localeCompare(a.dateIso || '') || b.id - a.id)
  }, [estimates.data, petById, ownerById, q])

  const modalOpen = adding || !!editing
  const closeModal = () => { setEditing(null); onAddingHandled?.() }

  return (
    <Card className="p-0">
      <div className="flex items-center gap-3 border-b border-line p-4">
        <div className="relative w-full max-w-xs">
          <Search size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-450" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search estimate, patient or owner" className="ps-9" aria-label={t('Search estimate, patient or owner')} />
        </div>
      </div>
      <div className="p-2">
        {estimates.loading ? <Spinner /> : estimates.error ? <LoadError error={estimates.error} onRetry={estimates.reload} /> : (
          <DataTable
            dim={estimates.refreshing}
            rows={rows}
            onRowClick={(e) => setEditing(e)}
            rowLabel={(e) => e.number}
            empty={q ? <EmptyState title="No estimates match that search." />
              : <EmptyState icon={FileText} title="No estimates yet." hint="Build a quote a client can approve, then convert it to an invoice in one click." />}
            initialSort={{ key: 'dateIso', dir: 'desc' }}
            columns={[
              { key: 'number', label: 'Estimate', primary: true, render: (r) => r.number },
              { key: 'dateIso', label: 'Date', sortValue: (r) => r.dateIso, render: (r) => <DateText value={r.dateIso} /> },
              { key: '_pet', label: 'Patient', render: (r) => <div><div className="text-ink-900">{r._pet}</div>{r._owner && <div className="text-caption text-ink-450">{r._owner}</div>}</div> },
              { key: 'grandTotal', label: 'Total', unit: 'T', align: 'right', sortValue: (r) => r.grandTotal, render: (r) => fmtToman(r.grandTotal) },
              { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
            ]}
          />
        )}
      </div>

      {modalOpen && (
        <EstimateModal open estimate={editing}
          pets={pets} owners={owners} services={services} inventory={inventory}
          onClose={closeModal}
          onSaved={() => { closeModal(); estimates.reload() }}
          onConverted={() => { closeModal(); estimates.reload(); onConverted?.() }} />
      )}
    </Card>
  )
}
