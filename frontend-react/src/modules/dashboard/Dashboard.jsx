import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { PawPrint, CalendarDays, Receipt, Boxes, Clock3, AlertTriangle, ArrowRight, Syringe, LogIn, Check } from 'lucide-react'
import { api } from '../../lib/api.js'
import { useBranchScope } from '../../lib/branch.jsx'
import { usePrefs } from '../../lib/prefs.jsx'
import { useApi } from '../../lib/useApi.js'
import { usePageMeta } from '../../shell/crumbs.jsx'
import { PageHeader } from '../../components/PageHeader.jsx'
import { Card, MetricCard } from '../../components/Card.jsx'
import { Button } from '../../components/Button.jsx'
import { Spinner, Notice, EmptyState } from '../../components/Feedback.jsx'
import { DateText } from '../../components/DateText.jsx'
import { fmtToman, SPECIES_EMOJI, ownerName } from '../../lib/format.js'
import { fmtTime, parseIso, isoDay } from '../../lib/calendar.js'

const pad = (n) => String(n).padStart(2, '0')
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const DAY = 86400000
const daysUntil = (iso) => { if (!iso) return null; const d = new Date(iso); return Number.isNaN(d.getTime()) ? null : Math.round((d - new Date()) / DAY) }

const STATUS_DOT = { Upcoming: 'var(--action)', Arrived: 'var(--sev-mild)', Completed: 'var(--sev-normal)', Cancelled: 'var(--ink-300)', 'No-show': 'var(--sev-moderate)' }

export default function Dashboard() {
  usePageMeta('Dashboard', [])
  const { fmt, t } = usePrefs()

  const pets = useApi('/pets')
  const owners = useApi('/owners')
  const appointments = useApi('/appointments')
  async function setStatus(a, status) {
    await api.put(`/appointments/${a.id}`, { ...a, status })
    appointments.reload()
  }
  const invoices = useApi('/invoices')
  const inventory = useApi('/inventory')
  const vaccines = useApi('/vaccines')
  const settings = useApi('/settings')

  const loading = pets.loading || appointments.loading || invoices.loading || inventory.loading
  const failed = pets.error || appointments.error

  const today = todayIso()
  const petById = useMemo(() => { const m = {}; (pets.data || []).forEach((p) => { m[p.id] = p }); return m }, [pets.data])
  const ownerById = useMemo(() => { const m = {}; (owners.data || []).forEach((o) => { m[o.id] = o }); return m }, [owners.data])

  const stats = useMemo(() => {
    const petsN = (pets.data || []).filter((p) => !p.archived).length
    const outstanding = (invoices.data || []).filter((i) => !i.archived).reduce((s, i) => s + Math.max(0, i.balance || 0), 0)
    const items = (inventory.data?.items || []).filter((it) => !it.archived)
    const lowStock = settings.data?.lowStockThreshold ?? 5
    const expiryDays = settings.data?.expiryAlertDays ?? 30
    const alerts = items.filter((it) => (it.quantity || 0) <= lowStock || (() => { const d = daysUntil(it.expiryIso); return d != null && d <= expiryDays })())
      .map((it) => ({ ...it, _low: (it.quantity || 0) <= lowStock, _expiry: daysUntil(it.expiryIso) }))
    return { petsN, outstanding, invN: items.length, alerts }
  }, [pets.data, invoices.data, inventory.data, settings.data])

  const scope = useBranchScope()
  const todaysAppts = useMemo(() => (appointments.data || [])
    .filter((a) => { if (a.archived || !scope.inScope(a)) return false; const d = parseIso(a.dateIso); return d && isoDay(d) === today })
    .sort((a, b) => (a.dateIso || '').localeCompare(b.dateIso || '')), [appointments.data, today, scope.inScope])

  const vaccinesDue = useMemo(() => (vaccines.data || [])
    .filter((v) => !v.archived && /^\d{4}-\d{2}-\d{2}/.test(v.nextDueIso || ''))
    .map((v) => ({ ...v, _due: Math.round((new Date(v.nextDueIso) - new Date()) / DAY) }))
    .filter((v) => v._due != null && v._due <= 30)
    .sort((a, b) => a._due - b._due), [vaccines.data])

  const greeting = (() => {
    const h = new Date().getHours()
    if (h < 5) return t('Good night')
    if (h < 12) return t('Good morning')
    if (h < 18) return t('Good afternoon')
    return t('Good evening')
  })()

  return (
    <div className="anim-fade">
      <PageHeader title={greeting} subtitle={fmt(new Date(), { mode: 'full' })}
        actions={<>
          <Button to="/appointments" variant="secondary" icon={CalendarDays}>{t('New appointment')}</Button>
          <Button to="/patients?new=1" icon={PawPrint}>{t('New patient')}</Button>
        </>} />

      {loading ? <Spinner /> : (
        <div className="space-y-6">
          {failed && <Notice tone="warn" title={t('Some data couldn’t load')}>{t('Check that the backend service is running.')}</Notice>}

          <div data-tour="dash-metrics" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <MetricCard label={t('Active patients')} value={stats.petsN} icon={PawPrint} />
            <MetricCard label={t('Appointments today')} value={todaysAppts.length} icon={CalendarDays} />
            <MetricCard label={t('Outstanding balance')} value={fmtToman(stats.outstanding)} icon={Receipt} tone={stats.outstanding > 0 ? 'var(--sev-moderate)' : undefined} />
            <MetricCard label={t('Inventory items')} value={stats.invN} icon={Boxes} />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
            {/* Today's schedule */}
            <Card className="p-0" data-tour="dash-schedule">
              <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                <span className="text-section font-semibold text-ink-900">{t('Today’s schedule')}</span>
                <Button to="/appointments" variant="ghost" size="sm" iconRight={ArrowRight}>{t('All appointments')}</Button>
              </div>
              {todaysAppts.length === 0 ? (
                <EmptyState compact icon={CalendarDays} title={t('Nothing scheduled today.')} hint={t('Enjoy the calm — or book an appointment.')} />
              ) : (
                <ul>
                  {todaysAppts.map((a) => {
                    const pet = petById[a.petId]
                    const owner = pet ? ownerById[pet.ownerId] : null
                    return (
                      <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-5 py-3 last:border-b-0">
                        <Link to={pet ? `/patients/${pet.id}` : '/appointments'} className="flex min-w-[12rem] flex-1 items-center gap-3 rounded-control hover:opacity-80">
                          <span className="w-14 shrink-0 text-sm font-medium tnum text-ink-900">{fmtTime(a.dateIso) || '—'}</span>
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sunken text-base" aria-hidden>{SPECIES_EMOJI[pet?.species] || '🐾'}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-base text-ink-900">{pet?.name || t('Unknown patient')}</span>
                            <span className="block truncate text-caption text-ink-450">{[a.type && t(a.type), ownerName(owner)].filter(Boolean).join(' · ')}</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-caption text-ink-450">
                            <span className="h-2 w-2 rounded-full" style={{ background: STATUS_DOT[a.status] || 'var(--ink-300)' }} />{t(a.status)}
                          </span>
                        </Link>
                        {/* Front-desk one-click flow: check in → done → invoice */}
                        <span className="ms-auto flex gap-1">
                          {a.status === 'Upcoming' && <Button size="sm" variant="secondary" icon={LogIn} onClick={() => setStatus(a, 'Arrived')}>Arrived</Button>}
                          {(a.status === 'Upcoming' || a.status === 'Arrived') && <Button size="sm" variant="ghost" icon={Check} onClick={() => setStatus(a, 'Completed')}>Done</Button>}
                          {pet && <Button size="sm" variant="ghost" icon={Receipt} to={`/billing?new=1&petId=${pet.id}`}>Invoice</Button>}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Card>

            <div className="space-y-4">
              {/* Inventory alerts */}
              <Card className="p-0" data-tour="dash-inventory">
                <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                  <span className="text-section font-semibold text-ink-900">{t('Inventory alerts')}</span>
                  <Button to="/inventory" variant="ghost" size="sm" iconRight={ArrowRight}>{t('Inventory')}</Button>
                </div>
                {stats.alerts.length === 0 ? (
                  <EmptyState compact icon={Boxes} title={t('Stock looks healthy.')} hint={t('No low or expiring items.')} />
                ) : (
                  <ul>
                    {stats.alerts.slice(0, 6).map((it) => (
                      <li key={it.id} className="flex items-center gap-3 border-b border-line px-5 py-3 last:border-b-0">
                        <AlertTriangle size={16} className="shrink-0" style={{ color: it._low ? 'var(--sev-moderate)' : 'var(--sev-mild)' }} aria-hidden />
                        <span className="min-w-0 flex-1 truncate text-base text-ink-900">{it.name}</span>
                        <span className="text-caption text-ink-450">
                          {it._low ? t('{n} left', { n: it.quantity }) : it._expiry < 0 ? t('Expired') : it._expiry != null ? <span className="inline-flex items-center gap-1"><Clock3 size={12} />{t('{n}d', { n: it._expiry })}</span> : ''}
                        </span>
                      </li>
                    ))}
                    {stats.alerts.length > 6 && <li className="px-5 py-2 text-caption text-ink-450">{t('+{n} more', { n: stats.alerts.length - 6 })}</li>}
                  </ul>
                )}
              </Card>

              {/* Vaccinations due */}
              <Card className="p-0" data-tour="dash-vaccines">
                <div className="flex items-center gap-2 border-b border-line px-5 py-3.5">
                  <Syringe size={16} className="text-action-ink" aria-hidden />
                  <span className="text-section font-semibold text-ink-900">{t('Vaccinations due')}</span>
                </div>
                {vaccinesDue.length === 0 ? (
                  <EmptyState compact icon={Syringe} title={t('Nothing due.')} hint={t('No vaccinations due in the next 30 days.')} />
                ) : (
                  <ul>
                    {vaccinesDue.slice(0, 6).map((v) => {
                      const pet = petById[v.petId]
                      const overdue = v._due < 0
                      return (
                        <li key={v.id}>
                          <Link to={pet ? `/patients/${pet.id}` : '/patients'} className="flex items-center gap-3 border-b border-line px-5 py-3 last:border-b-0 hover:bg-hover">
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sunken text-base" aria-hidden>{SPECIES_EMOJI[pet?.species] || '🐾'}</span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-base text-ink-900">{v.name}</span>
                              <span className="block truncate text-caption text-ink-450">{pet?.name || t('Unknown patient')}</span>
                            </span>
                            <span className={`whitespace-nowrap text-caption ${overdue ? 'text-sev-severe' : 'text-sev-moderate'}`}>
                              {overdue ? t('Overdue') : <DateText value={v.nextDueIso} />}
                            </span>
                          </Link>
                        </li>
                      )
                    })}
                    {vaccinesDue.length > 6 && <li className="px-5 py-2 text-caption text-ink-450">{t('+{n} more', { n: vaccinesDue.length - 6 })}</li>}
                  </ul>
                )}
              </Card>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
