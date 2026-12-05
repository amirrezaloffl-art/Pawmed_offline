import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Plus, CalendarDays, List } from 'lucide-react'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { usePageMeta } from '../../shell/crumbs.jsx'
import { PageHeader, LoadError } from '../../components/PageHeader.jsx'
import { Button } from '../../components/Button.jsx'
import { Card } from '../../components/Card.jsx'
import { SegmentedControl } from '../../components/Field.jsx'
import { Spinner, EmptyState } from '../../components/Feedback.jsx'
import { SPECIES_EMOJI, ownerName } from '../../lib/format.js'
import {
  monthGrid, WEEKDAYS, dayNum, monthLabel, addMonths, isToday, isoDay, parseIso, fmtTime,
} from '../../lib/calendar.js'
import { useIsPhone } from '../../lib/useMediaQuery.js'
import { AppointmentFormModal } from './AppointmentFormModal.jsx'
import { useBranchScope } from '../../lib/branch.jsx'

const STATUS_DOT = {
  Upcoming: 'var(--action-ink)', Arrived: 'var(--sev-mild)', Completed: 'var(--sev-normal)',
  Cancelled: 'var(--ink-300)', 'No-show': 'var(--sev-mild)',
}
const STATUS_BADGE = {
  Upcoming: 'info', Arrived: 'warn', Completed: 'ok', Cancelled: 'muted', 'No-show': 'warn',
}

function StatusBadge({ status }) {
  const { t } = usePrefs()
  const tones = {
    info: { bg: 'var(--info-bg)', fg: 'var(--action-ink)' },
    ok: { bg: 'color-mix(in srgb, var(--sev-normal) 16%, transparent)', fg: 'var(--sev-normal)' },
    warn: { bg: 'var(--warn-bg)', fg: 'var(--sev-mild)' },
    muted: { bg: 'var(--surface-sunken)', fg: 'var(--ink-450)' },
  }[STATUS_BADGE[status] || 'muted']
  return <span className="rounded-full px-2 py-0.5 text-micro font-medium" style={{ background: tones.bg, color: tones.fg }}>{t(status)}</span>
}

export default function AppointmentsList() {
  usePageMeta('Appointments', [{ label: 'Appointments' }])
  const { calendar, t, dir, fmt, digits } = usePrefs()
  const PrevIcon = dir === 'rtl' ? ChevronRight : ChevronLeft
  const NextIcon = dir === 'rtl' ? ChevronLeft : ChevronRight
  const [view, setView] = useState('calendar')
  const [cursor, setCursor] = useState(() => new Date())
  const [selected, setSelected] = useState(() => isoDay(new Date())) // phone agenda day
  const phone = useIsPhone()
  const [editing, setEditing] = useState(null)
  const [adding, setAdding] = useState(null) // null | { date, petId } | true
  // Deep link from search / patient pages: /appointments?new=1&petId=12
  const [params, setParams] = useSearchParams()
  useEffect(() => {
    if (params.get('new') === '1') { setAdding({ petId: params.get('petId') ? Number(params.get('petId')) : undefined }); setParams({}, { replace: true }) }
  }, [params]) // eslint-disable-line react-hooks/exhaustive-deps

  const appts = useApi('/appointments')
  const pets = useApi('/pets')
  const owners = useApi('/owners')

  const petById = useMemo(() => { const m = {}; (pets.data || []).forEach((p) => { m[p.id] = p }); return m }, [pets.data])
  const ownerById = useMemo(() => { const m = {}; (owners.data || []).forEach((o) => { m[o.id] = o }); return m }, [owners.data])

  const scope = useBranchScope()
  const inBranch = useMemo(() => (appts.data || []).filter(scope.inScope), [appts.data, scope.inScope])
  const byDay = useMemo(() => {
    const m = {}
    ;inBranch.filter((a) => !a.archived).forEach((a) => {
      const d = parseIso(a.dateIso); if (!d) return
      const k = isoDay(d);(m[k] = m[k] || []).push(a)
    })
    Object.values(m).forEach((list) => list.sort((a, b) => (a.dateIso || '').localeCompare(b.dateIso || '')))
    return m
  }, [inBranch])

  const cells = useMemo(() => monthGrid(cursor, calendar), [cursor, calendar])
  const loading = appts.loading || pets.loading
  const petLabel = (a) => { const p = petById[a.petId]; return p ? p.name : t('Patient') }
  const reload = () => { appts.reload() }

  function onSaved() { setEditing(null); setAdding(null); reload() }

  return (
    <div className="anim-fade">
      <PageHeader title="Appointments"
        subtitle={monthLabel(cursor, calendar)}
        actions={<>
          <SegmentedControl value={view} onChange={setView} label="View"
            items={[{ value: 'calendar', label: 'Calendar', icon: CalendarDays }, { value: 'list', label: 'List', icon: List }]} />
          {scope.control}
          <Button icon={Plus} onClick={() => setAdding(true)}>New appointment</Button>
        </>} />

      {loading ? <Spinner /> : appts.error ? <LoadError error={appts.error} onRetry={appts.reload} /> : view === 'calendar' ? (
        <Card className="p-3 sm:p-4">
          {/* month nav */}
          <div data-tour="appointments-nav" className="mb-3 flex items-center gap-2">
            <button type="button" onClick={() => setCursor((c) => addMonths(c, -1, calendar))} aria-label={t('Previous month')}
              className="inline-flex h-9 w-9 items-center justify-center rounded-control text-ink-600 hover:bg-hover"><PrevIcon size={18} /></button>
            <button type="button" onClick={() => setCursor(new Date())}
              className="h-9 rounded-control px-3 text-sm font-medium text-ink-600 hover:bg-hover">{t('Today')}</button>
            <button type="button" onClick={() => setCursor((c) => addMonths(c, 1, calendar))} aria-label={t('Next month')}
              className="inline-flex h-9 w-9 items-center justify-center rounded-control text-ink-600 hover:bg-hover"><NextIcon size={18} /></button>
            <div className="ms-auto text-section font-semibold text-ink-900 sm:ms-2">{digits(monthLabel(cursor, calendar))}</div>
          </div>

          {/* weekday header */}
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAYS[calendar].map((w) => (
              <div key={w} className="pb-1 text-center text-caption font-medium text-ink-450">{t(w)}</div>
            ))}
          </div>
          {/* day grid — phones: compact cells with dots + agenda below; wider: chips in cells */}
          <div data-tour="appointments-grid" className="grid grid-cols-7 gap-1">
            {cells.map((cell, i) => {
              const key = isoDay(cell.date)
              const list = byDay[key] || []
              const today = isToday(cell.date)
              const day = dayNum(cell.date, calendar)
              if (phone) {
                const sel = key === selected
                return (
                  <button key={i} type="button" onClick={() => setSelected(key)} aria-pressed={sel}
                    aria-label={`${fmt(key, { mode: 'long' })}${list.length ? ` · ${list.length}` : ''}`}
                    className={`flex h-12 flex-col items-center justify-center gap-1 rounded-control border transition-colors ${sel ? 'border-action bg-action-soft' : cell.inMonth ? 'border-line active:bg-hover' : 'border-transparent opacity-40'}`}>
                    <span className={`text-sm tnum ${sel || today ? 'font-semibold text-action-ink' : 'text-ink-600'}`}>{digits(day)}</span>
                    <span className="flex h-1.5 items-center gap-0.5" aria-hidden>
                      {list.slice(0, 3).map((a) => <span key={a.id} className="h-1.5 w-1.5 rounded-full" style={{ background: STATUS_DOT[a.status] || 'var(--ink-300)' }} />)}
                    </span>
                  </button>
                )
              }
              return (
                <div key={i} onClick={() => setAdding({ date: key })}
                  className={`min-h-[92px] cursor-pointer rounded-control border p-1.5 text-start transition-colors ${cell.inMonth ? 'border-line hover:bg-hover' : 'border-transparent opacity-40'} ${today ? 'ring-1 ring-action' : ''}`}>
                  <button type="button" onClick={(e) => { e.stopPropagation(); setAdding({ date: key }) }}
                    aria-label={`${t('New appointment')} · ${fmt(key, { mode: 'long' })}`}
                    className={`mb-1 rounded px-0.5 text-caption tnum ${today ? 'font-semibold text-action-ink' : 'text-ink-450'}`}>{digits(day)}</button>
                  <div className="space-y-1">
                    {list.slice(0, 3).map((a) => (
                      <button key={a.id} type="button"
                        onClick={(e) => { e.stopPropagation(); setEditing(a) }}
                        title={`${fmtTime(a.dateIso)} · ${petLabel(a)} · ${t(a.type || 'Visit')}`}
                        className={`flex w-full items-center gap-1 truncate rounded bg-sunken px-1.5 py-0.5 text-start text-micro text-ink-600 hover:bg-hover ${a.status === 'Cancelled' ? 'line-through opacity-60' : ''}`}>
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: STATUS_DOT[a.status] || 'var(--ink-300)' }} />
                        <span className="tnum">{fmtTime(a.dateIso)}</span>
                        <span className="truncate text-ink-900">{petLabel(a)}</span>
                      </button>
                    ))}
                    {list.length > 3 && <div className="px-1 text-micro text-ink-450">{t('+{n} more', { n: digits(list.length - 3) })}</div>}
                  </div>
                </div>
              )
            })}
          </div>
          {phone && (
            <div className="mt-4 border-t border-line pt-3">
              <div className="mb-1 flex items-center justify-between gap-2">
                <div className="min-w-0 text-card font-semibold text-ink-900">{fmt(selected, { mode: 'full' })}</div>
                <Button size="sm" variant="secondary" icon={Plus} onClick={() => setAdding({ date: selected })}>Book</Button>
              </div>
              {(byDay[selected] || []).length ? (
                <div className="divide-y divide-line">
                  {byDay[selected].map((a) => <ApptRow key={a.id} a={a} petById={petById} ownerById={ownerById} onEdit={setEditing} />)}
                </div>
              ) : (
                <div className="py-4 text-center text-sm text-ink-450">{t('No appointments.')}</div>
              )}
            </div>
          )}
        </Card>
      ) : (
        <ListView appts={inBranch} petById={petById} ownerById={ownerById} onEdit={setEditing} />
      )}

      {(adding || editing) && (
        <AppointmentFormModal open existing={editing || undefined}
          defaultDate={adding && adding.date ? adding.date : undefined}
          defaultPetId={adding && adding.petId ? adding.petId : undefined}
          pets={pets.data || []} owners={owners.data || []}
          onClose={() => { setEditing(null); setAdding(null) }} onSaved={onSaved} />
      )}
    </div>
  )
}

function ApptRow({ a, petById, ownerById, onEdit }) {
  const { t } = usePrefs()
  const p = petById[a.petId]; const o = p ? ownerById[p.ownerId] : null
  return (
    <button type="button" onClick={() => onEdit(a)}
      className="flex w-full items-center gap-3 rounded-control px-1 py-2.5 text-start hover:bg-hover">
      <span className="w-[4.5rem] shrink-0 whitespace-nowrap text-sm tnum text-ink-600">{fmtTime(a.dateIso)}</span>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sunken text-sm" aria-hidden>{p ? (SPECIES_EMOJI[p.species] || '🐾') : '🐾'}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-medium text-ink-900">{p ? p.name : t('Patient')}</span>
        <span className="block truncate text-caption text-ink-450">{[a.type ? t(a.type) : t('Visit'), o ? ownerName(o) : null].filter(Boolean).join(' · ')}</span>
      </span>
      <StatusBadge status={a.status} />
    </button>
  )
}

function ListView({ appts, petById, ownerById, onEdit }) {
  const { fmt } = usePrefs()
  const upcoming = useMemo(() => appts.filter((a) => !a.archived)
    .sort((a, b) => (a.dateIso || '').localeCompare(b.dateIso || '')), [appts])
  const groups = useMemo(() => {
    const m = {}
    upcoming.forEach((a) => { const d = parseIso(a.dateIso); if (!d) return; (m[isoDay(d)] = m[isoDay(d)] || []).push(a) })
    return Object.entries(m).sort((a, b) => a[0].localeCompare(b[0]))
  }, [upcoming])

  if (!groups.length) return <Card data-tour="appointments-list" className="p-2"><EmptyState icon={CalendarDays} title="No appointments." hint="Book one to see it here and on the calendar." /></Card>

  return (
    <div data-tour="appointments-list" className="space-y-4">
      {groups.map(([day, list]) => (
        <Card key={day} className="p-4">
          <div className="mb-2 text-caption font-medium uppercase tracking-wide text-ink-450 tnum">{fmt(day, { mode: 'long' })}</div>
          <div className="divide-y divide-line">
            {list.map((a) => <ApptRow key={a.id} a={a} petById={petById} ownerById={ownerById} onEdit={onEdit} />)}
          </div>
        </Card>
      ))}
    </div>
  )
}
