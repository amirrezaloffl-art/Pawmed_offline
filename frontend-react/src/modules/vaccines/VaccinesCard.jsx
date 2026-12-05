import { useMemo, useState } from 'react'
import { Plus, Syringe, CalendarClock } from 'lucide-react'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { Card } from '../../components/Card.jsx'
import { Button } from '../../components/Button.jsx'
import { Spinner } from '../../components/Feedback.jsx'
import { LoadError } from '../../components/PageHeader.jsx'
import { DateText } from '../../components/DateText.jsx'
import { VaccineModal } from './VaccineModal.jsx'

const DAY = 86400000
const isIso = (s) => /^\d{4}-\d{2}-\d{2}/.test(s || '')
const daysUntil = (iso) => { if (!isIso(iso)) return null; const d = new Date(iso); return Number.isNaN(d.getTime()) ? null : Math.round((d - new Date()) / DAY) }

/** Vaccination history + due dates for one patient. */
export function VaccinesCard({ petId }) {
  const { t } = usePrefs()
  const vaccinesApi = useApi(`/vaccines?pet_id=${encodeURIComponent(petId)}`)
  const [editing, setEditing] = useState(null) // vaccine | 'new'

  const rows = useMemo(() => (vaccinesApi.data || []).filter((v) => !v.archived)
    .sort((a, b) => (b.dateGivenIso || '').localeCompare(a.dateGivenIso || '')), [vaccinesApi.data])

  return (
    <Card className="p-0">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line px-4 py-3 sm:px-5 sm:py-3.5">
        <span className="inline-flex items-center gap-2 text-section font-semibold text-ink-900"><Syringe size={17} className="text-action-ink" />{t('Vaccinations')}</span>
        <Button variant="ghost" size="sm" icon={Plus} onClick={() => setEditing('new')}>{t('Add vaccination')}</Button>
      </div>

      {vaccinesApi.loading ? <Spinner /> : vaccinesApi.error ? <LoadError error={vaccinesApi.error} onRetry={vaccinesApi.reload} /> : rows.length === 0 ? (
        <div className="px-5 py-6 text-caption text-ink-450">{t('No vaccinations recorded yet.')}</div>
      ) : (
        <ul>
          {rows.map((v) => {
            const due = daysUntil(v.nextDueIso)
            const overdue = due != null && due < 0
            const soon = due != null && due >= 0 && due <= 30
            return (
              <li key={v.id}>
                <button type="button" onClick={() => setEditing(v)}
                  className="flex w-full items-center gap-3 border-b border-line px-5 py-3 text-start last:border-b-0 hover:bg-hover">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-medium text-ink-900">{v.name}</span>
                    <span className="block truncate text-caption text-ink-450">
                      {isIso(v.dateGivenIso) ? <><span>{t('Given')} </span><DateText value={v.dateGivenIso} /></> : '—'}
                      {v.administeredBy ? ` · ${v.administeredBy}` : ''}
                    </span>
                  </span>
                  {isIso(v.nextDueIso) && (
                    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-caption ${overdue ? 'text-sev-severe' : soon ? 'text-sev-moderate' : 'text-ink-450'}`}>
                      <CalendarClock size={13} />
                      {overdue ? t('Overdue') : t('Due')} <DateText value={v.nextDueIso} />
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {editing && (
        <VaccineModal open petId={petId} vaccine={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)} onSaved={() => { setEditing(null); vaccinesApi.reload() }} />
      )}
    </Card>
  )
}
