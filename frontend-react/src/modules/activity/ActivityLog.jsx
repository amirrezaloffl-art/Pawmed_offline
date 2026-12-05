import { useMemo, useState } from 'react'
import { History, Search } from 'lucide-react'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { usePageMeta } from '../../shell/crumbs.jsx'
import { PageHeader, LoadError } from '../../components/PageHeader.jsx'
import { Card } from '../../components/Card.jsx'
import { Input, SegmentedControl } from '../../components/Field.jsx'
import { useCurrentUser } from '../../lib/user.jsx'
import { AuditTrail } from './AuditTrail.jsx'
import { DataTable } from '../../components/DataTable.jsx'
import { EmptyState, Spinner } from '../../components/Feedback.jsx'
import { DateText } from '../../components/DateText.jsx'
import { actionLabel, messageText } from './activityText.js'

const ACTION_TONE = {
  create: { color: 'var(--sev-normal)', bg: 'rgba(92, 194, 142, 0.15)' },
  update: { color: 'var(--action-ink)', bg: 'var(--info-bg)' },
  delete: { color: 'var(--sev-severe)', bg: 'var(--danger-bg)' },
  restore: { color: 'var(--sev-moderate)', bg: 'rgba(239, 139, 80, 0.15)' },
}
function ActionBadge({ action }) {
  const { t } = usePrefs()
  const verb = String(action || '').toLowerCase().split('.').pop()
  const key = /^(create|created|add|admit)$/.test(verb) ? 'create' : /^(archive|void|cancelled|delete)$/.test(verb) ? 'delete' : /^(restore|reopen)$/.test(verb) ? 'restore' : verb
  const tone = ACTION_TONE[key] || { color: 'var(--ink-450)', bg: 'var(--surface-sunken)' }
  return <span className="inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-caption font-medium" style={{ color: tone.color, background: tone.bg }}>{actionLabel(action, t)}</span>
}

const pad = (n) => String(n).padStart(2, '0')
const timeOf = (ts) => { const d = new Date(ts); return Number.isNaN(d.getTime()) ? '' : `${pad(d.getHours())}:${pad(d.getMinutes())}` }

export default function ActivityLog() {
  usePageMeta('Activity log', [{ label: 'Activity log' }])
  const { t, digits } = usePrefs()
  const [q, setQ] = useState('')
  const [tab, setTab] = useState('activity')
  const { role } = useCurrentUser()
  const canAudit = role === 'admin' || role === 'vet'
  const activity = useApi('/activity-log?limit=200')

  const rows = useMemo(() => {
    const list = activity.data || []
    const s = q.trim().toLowerCase()
    if (!s) return list
    return list.filter((r) => [r.message, r.action, r.refType].some((v) => String(v || '').toLowerCase().includes(s)))
  }, [activity.data, q])

  return (
    <div className="anim-fade">
      <PageHeader title="Activity log" subtitle="A record of changes made in the system" />
      {canAudit && <SegmentedControl value={tab} onChange={setTab} label="Activity log" className="mb-4"
        items={[{ value: 'activity', label: 'Activity' }, { value: 'audit', label: 'Audit trail' }]} />}
      {tab === 'audit' && canAudit ? <AuditTrail /> : (

      <Card className="p-0">
        <div className="flex items-center gap-3 border-b border-line p-4">
          <div className="relative w-full max-w-md" data-tour="activity-search">
            <Search size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-450" aria-hidden />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the log" className="ps-9" aria-label={t('Search the log')} />
          </div>
        </div>
        <div className="p-2" data-tour="activity-table">
          {activity.loading ? <Spinner /> : activity.error ? <LoadError error={activity.error} onRetry={activity.reload} /> : (
            <DataTable
              dim={activity.refreshing}
              rows={rows}
              empty={<EmptyState icon={History} title="Nothing logged yet." hint="Changes to patients, appointments and invoices will appear here." />}
              columns={[
                { key: 'timestamp', label: 'When', width: 170, sortValue: (r) => r.timestamp,
                  render: (r) => <span className="tnum text-ink-900"><DateText value={r.timestamp} /> <span className="text-ink-450">{digits(timeOf(r.timestamp))}</span></span> },
                { key: 'action', label: 'Action', width: 170, render: (r) => <ActionBadge action={r.action} /> },
                { key: 'message', label: 'Detail', primary: true, render: (r) => messageText(r.message, t) },
              ]}
              initialSort={{ key: 'timestamp', dir: 'desc' }}
            />
          )}
        </div>
      </Card>
      )}
    </div>
  )
}
