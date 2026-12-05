import { useMemo, useState } from 'react'
import { Wallet, Clock3, Receipt, PawPrint, Package, TrendingUp, Users, UserPlus, Repeat, MessageSquareText } from 'lucide-react'
import * as g from 'date-fns'
import * as j from 'date-fns-jalali'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { usePageMeta } from '../../shell/crumbs.jsx'
import { PageHeader, LoadError } from '../../components/PageHeader.jsx'
import { Card, MetricCard } from '../../components/Card.jsx'
import { Button } from '../../components/Button.jsx'
import { SegmentedControl } from '../../components/Field.jsx'
import { DataTable } from '../../components/DataTable.jsx'
import { EmptyState, Spinner } from '../../components/Feedback.jsx'
import { DateText } from '../../components/DateText.jsx'
import { PhoneText } from '../../components/PhoneText.jsx'
import { fmtToman, ownerName } from '../../lib/format.js'
import { isoDay, toIsoDay } from '../../lib/calendar.js'
import { dateLocale } from '../../lib/date.js'
import { ComposeModal } from '../reminders/Reminders.jsx'
import { METHOD_LABEL } from '../billing/InvoicePayments.jsx'
import { useBranches } from '../../lib/branch.jsx'
import { Select } from '../../components/Field.jsx'

const PERIODS = [
  { value: 'month', label: 'This month' }, { value: 'lastMonth', label: 'Last month' },
  { value: 'year', label: 'This year' }, { value: 'last12', label: '12 months' }, { value: 'all', label: 'All time' },
]

/** [from, to) as ISO days for a named period in the active calendar, plus the equal-length period before it. */
function periodRange(period, calendar) {
  const L = calendar === 'jalali' ? j : g
  const now = new Date()
  let from; let to = L.addDays(L.startOfDay(now), 1)
  if (period === 'month') from = L.startOfMonth(now)
  else if (period === 'lastMonth') { from = L.startOfMonth(L.addMonths(now, -1)); to = L.startOfMonth(now) }
  else if (period === 'year') from = L.startOfYear(now)
  else if (period === 'last12') from = L.startOfMonth(L.addMonths(now, -11))
  else return { from: '0000-00-00', to: '9999-99-99', prevFrom: null, prevTo: null }
  const span = to - from
  return { from: isoDay(from), to: isoDay(to), prevFrom: isoDay(new Date(from.getTime() - span)), prevTo: isoDay(from) }
}

const inRange = (d, r) => d && d >= r.from && d < r.to

export default function Reports() {
  usePageMeta('Reports', [{ label: 'Reports' }])
  const { t, calendar } = usePrefs()
  const [period, setPeriod] = useState('month')
  const [tab, setTab] = useState('overview')
  const { multi, active } = useBranches()
  const [branch, setBranch] = useState('all')
  const range = useMemo(() => periodRange(period, calendar), [period, calendar])

  const invoices = useApi('/invoices')
  const payments = useApi('/payments')
  const appointments = useApi('/appointments')
  const pets = useApi('/pets')
  const owners = useApi('/owners')
  const services = useApi('/services')
  const inventory = useApi('/inventory')
  const settings = useApi('/settings')
  const loading = [invoices, payments, appointments, pets, owners, services, inventory].some((x) => x.loading)
  // Branch filter applies to branched records only; patients, owners and stock are shared.
  const inB = (r) => branch === 'all' || r.branchId == null || String(r.branchId) === branch
  const data = { invoices: (invoices.data || []).filter(inB), payments: (payments.data || []).filter(inB), appointments: (appointments.data || []).filter(inB), pets: pets.data || [], owners: owners.data || [], services: services.data || [], inventory: inventory.data?.items || [], settings: settings.data }

  return (
    <div className="anim-fade">
      <PageHeader title="Reports" subtitle="Clinic performance, revenue, clients and money owed"
        actions={<>
          {multi && (
            <Select aria-label={t('Branch')} value={branch} onChange={(e) => setBranch(e.target.value)} className="h-8! w-auto! min-w-[9rem] text-sm">
              <option value="all">{t('All branches')}</option>
              {active.map((b) => <option key={b.id} value={String(b.id)}>{b.name}</option>)}
            </Select>
          )}
          <SegmentedControl value={period} onChange={setPeriod} label="Date range" size="sm" items={PERIODS} />
        </>} />
      <SegmentedControl value={tab} onChange={setTab} label="Reports" className="mb-4"
        items={[{ value: 'overview', label: 'Overview' }, { value: 'revenue', label: 'Revenue' }, { value: 'clients', label: 'Clients' }, { value: 'debtors', label: 'Debtors' }]} />
      {loading ? <Spinner /> : invoices.error ? <LoadError error={invoices.error} onRetry={invoices.reload} /> : (
        tab === 'overview' ? <Overview d={data} range={range} />
          : tab === 'revenue' ? <Revenue d={data} range={range} />
            : tab === 'clients' ? <Clients d={data} range={range} period={period} />
              : <Debtors d={data} />
      )}
      <p className="mt-4 text-caption text-ink-450" data-tour="reports-note">{t('Collected = money received in the period (payments, deposits and refunds by date). Billed = invoices dated in the period.')}</p>
    </div>
  )
}

// Money actually taken: every payment except "credit" (spending an earlier deposit).
const collectedIn = (payments, r) => payments.filter((p) => p.kind !== 'credit' && inRange(p.atIso?.slice(0, 10), r)).reduce((s, p) => s + p.amount, 0)

function Overview({ d, range }) {
  const { t, digits } = usePrefs()
  const s = useMemo(() => {
    const inv = d.invoices.filter((i) => !i.archived && inRange(toIsoDay(i.dateIso), range))
    const today = isoDay(new Date())
    const lowLevel = d.settings?.lowStockThreshold ?? 5
    return {
      collected: collectedIn(d.payments, range),
      billed: inv.reduce((a, i) => a + (i.grandTotal || 0), 0),
      outstanding: d.invoices.filter((i) => !i.archived).reduce((a, i) => a + Math.max(0, i.balance || 0), 0),
      count: inv.length,
      avg: inv.length ? Math.round(inv.reduce((a, i) => a + (i.grandTotal || 0), 0) / inv.length) : 0,
      upcoming: d.appointments.filter((a) => !a.archived && (a.dateIso || '').slice(0, 10) >= today && a.status === 'Upcoming').length,
      activePets: d.pets.filter((p) => !p.archived).length,
      low: d.inventory.filter((it) => !it.archived && (it.quantity || 0) <= (it.reorderLevel ?? lowLevel)).length,
    }
  }, [d, range])
  return (
    <div className="space-y-4" data-tour="reports-content">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <MetricCard label={t('Collected')} value={fmtToman(s.collected)} icon={Wallet} tone="var(--sev-normal)" hint={`${fmtToman(s.billed)} ${t('billed')}`} />
        <MetricCard label={t('Outstanding')} value={fmtToman(s.outstanding)} icon={Clock3} tone={s.outstanding > 0 ? 'var(--sev-moderate)' : undefined} hint={t('All open invoices')} />
        <MetricCard label={t('Invoices')} value={digits(s.count)} icon={Receipt} hint={s.count ? `${t('Average')} ${fmtToman(s.avg)}` : undefined} />
        <MetricCard label={t('Upcoming appointments')} value={digits(s.upcoming)} icon={TrendingUp} />
        <MetricCard label={t('Active patients')} value={digits(s.activePets)} icon={PawPrint} />
        <MetricCard label={t('Low on stock')} value={digits(s.low)} icon={Package} tone={s.low > 0 ? 'var(--sev-moderate)' : undefined} />
      </div>
      <MonthlyChart payments={d.payments} />
    </div>
  )
}

/** Money collected per month for the last 12 months (calendar-aware buckets). Single series → no legend. */
function MonthlyChart({ payments }) {
  const { t, calendar, digits } = usePrefs()
  const [hover, setHover] = useState(null)
  const L = calendar === 'jalali' ? j : g
  const months = useMemo(() => {
    const now = new Date()
    return Array.from({ length: 12 }, (_, i) => {
      const start = L.startOfMonth(L.addMonths(now, i - 11))
      const end = L.startOfMonth(L.addMonths(now, i - 10))
      const r = { from: isoDay(start), to: isoDay(end) }
      return { key: r.from, label: L.format(start, 'MMM', { locale: dateLocale(calendar) }), full: L.format(start, 'MMMM yyyy', { locale: dateLocale(calendar) }), value: Math.max(0, collectedIn(payments, r)) }
    })
  }, [payments, calendar]) // eslint-disable-line react-hooks/exhaustive-deps
  const max = Math.max(...months.map((m) => m.value), 1)
  const W = 720; const H = 200; const pad = { l: 8, r: 8, t: 12, b: 26 }
  const bw = (W - pad.l - pad.r) / months.length
  const barW = Math.min(36, bw - 8)
  return (
    <Card className="p-5">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <span className="text-section font-semibold text-ink-900">{t('Collected per month')}</span>
        <span className="text-caption text-ink-450">{t('Last 12 months')}</span>
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={t('Collected per month')}>
          <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke="var(--chart-axis)" strokeWidth="1" />
          {[0.5, 1].map((f) => <line key={f} x1={pad.l} x2={W - pad.r} y1={pad.t + (H - pad.t - pad.b) * (1 - f)} y2={pad.t + (H - pad.t - pad.b) * (1 - f)} stroke="var(--chart-grid)" strokeWidth="1" />)}
          {months.map((m, i) => {
            const h = Math.round(((H - pad.t - pad.b) * m.value) / max)
            const x = pad.l + i * bw + (bw - barW) / 2
            const y = H - pad.b - h
            const r = Math.min(4, h)
            return (
              <g key={m.key} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                {/* hit target is the full column, larger than the bar */}
                <rect x={pad.l + i * bw} y={pad.t} width={bw} height={H - pad.t - pad.b} fill="transparent" />
                {h > 0 && <path d={`M${x},${H - pad.b} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${H - pad.b} Z`}
                  fill="var(--series-1)" opacity={hover == null || hover === i ? 1 : 0.55} />}
                <text x={pad.l + i * bw + bw / 2} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--ink-450)">{m.label}</text>
              </g>
            )
          })}
        </svg>
        {hover != null && (
          <div className="glass-float pointer-events-none absolute top-0 z-10 rounded-control px-3 py-2 text-sm"
            style={{ left: `${((hover + 0.5) / months.length) * 100}%`, transform: 'translateX(-50%)' }}>
            <div className="text-caption text-ink-450">{digits(months[hover].full)}</div>
            <div className="font-semibold text-ink-900 tnum">{fmtToman(months[hover].value)}</div>
          </div>
        )}
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-caption text-ink-450">{t('Show as table')}</summary>
        <table className="mt-2 w-full text-sm"><tbody>
          {months.map((m) => <tr key={m.key}><td className="py-1 text-ink-600">{digits(m.full)}</td><td className="py-1 text-end text-ink-900 tnum">{fmtToman(m.value)}</td></tr>)}
        </tbody></table>
      </details>
    </Card>
  )
}

/** Ranked horizontal bars — one hue, value as text beside it. */
function BarList({ title, rows, empty = 'Nothing in this period.' }) {
  const { t } = usePrefs()
  const max = Math.max(...rows.map((r) => r.value), 1)
  return (
    <Card className="p-5">
      <div className="mb-3 text-section font-semibold text-ink-900">{t(title)}</div>
      {!rows.length ? <div className="text-sm text-ink-450">{t(empty)}</div> : (
        <ul className="space-y-2.5">
          {rows.map((r) => (
            <li key={r.key || r.label}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-ink-900">{r.label}</span>
                <span className="shrink-0 text-ink-600 tnum">{fmtToman(r.value)}{r.sub ? <span className="ms-1.5 text-caption text-ink-450">{r.sub}</span> : null}</span>
              </div>
              <div className="h-2 rounded-full bg-sunken"><div className="h-2 rounded-full" style={{ width: `${Math.max(2, (r.value / max) * 100)}%`, background: 'var(--series-1)' }} /></div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function Revenue({ d, range }) {
  const { t, digits } = usePrefs()
  const r = useMemo(() => {
    const inv = d.invoices.filter((i) => !i.archived && inRange(toIsoDay(i.dateIso), range))
    const svcCat = Object.fromEntries(d.services.map((s) => [s.id, s.category || 'Other services']))
    const cost = Object.fromEntries(d.inventory.map((it) => [it.id, it.unitCost]))
    const byVet = {}; const byDept = {}; const byItem = {}
    let productSales = 0; let productCost = 0; let costKnown = true
    for (const i of inv) {
      const lines = i.lineItems || []
      const gross = lines.reduce((a, l) => a + (l.qty || 0) * (l.unitPrice || 0), 0) || 1
      const factor = (i.grandTotal || 0) / gross // spread invoice discount across its lines
      const vet = i.vet || t('Not recorded')
      byVet[vet] = (byVet[vet] || 0) + (i.grandTotal || 0)
      for (const l of lines) {
        const amt = Math.round((l.qty || 0) * (l.unitPrice || 0) * factor)
        const dept = l.type === 'service' ? t(svcCat[l.refId] || 'Other services') : t('Products & medication')
        byDept[dept] = (byDept[dept] || 0) + amt
        const k = l.name || '—'
        const e = byItem[k] || (byItem[k] = { name: k, type: l.type, qty: 0, revenue: 0 })
        e.qty += l.qty || 0; e.revenue += amt
        if (l.type !== 'service') {
          productSales += amt
          if (cost[l.refId] != null) productCost += (l.qty || 0) * cost[l.refId]; else costKnown = false
        }
      }
    }
    const byMethod = {}
    d.payments.filter((p) => p.kind !== 'credit' && inRange(p.atIso?.slice(0, 10), range)).forEach((p) => { byMethod[p.method] = (byMethod[p.method] || 0) + p.amount })
    const toRows = (o) => Object.entries(o).map(([label, value]) => ({ label, value })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value)
    return {
      byVet: toRows(byVet), byDept: toRows(byDept),
      byMethod: toRows(Object.fromEntries(Object.entries(byMethod).map(([k, v]) => [t(METHOD_LABEL[k] || k), v]))),
      top: Object.values(byItem).sort((a, b) => b.revenue - a.revenue).slice(0, 12),
      productSales, productCost, costKnown,
    }
  }, [d, range, t])
  const margin = r.productSales - r.productCost
  return (
    <div className="space-y-4" data-tour="reports-content">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <BarList title="By veterinarian" rows={r.byVet} />
        <BarList title="By department" rows={r.byDept} />
        <BarList title="By payment method" rows={r.byMethod} />
      </div>
      {r.productSales > 0 && (
        <Card className="p-5">
          <div className="text-section font-semibold text-ink-900">{t('Product margin')}</div>
          <p className="mt-1 text-sm text-ink-600">
            {t('Sales {s} · cost {c} · margin {m}', { s: fmtToman(r.productSales), c: fmtToman(r.productCost), m: fmtToman(margin) })}
            {r.productSales ? ` (${digits(Math.round((margin / r.productSales) * 100))}%)` : ''}
          </p>
          {!r.costKnown && <p className="mt-1 text-caption text-ink-450">{t('Some items have no purchase cost yet — margin is overstated until stock is received through Purchasing or a cost is entered.')}</p>}
        </Card>
      )}
      <Card className="p-0">
        <div className="border-b border-line px-5 py-3.5 text-section font-semibold text-ink-900">{t('Top services & products')}</div>
        <div className="p-2">
          <DataTable rows={r.top} rowKey={(x) => x.name} empty={<EmptyState compact title="No billed items in this period." />}
            columns={[
              { key: 'name', label: 'Item', primary: true },
              { key: 'type', label: 'Type', render: (x) => (x.type === 'service' ? t('Service') : t('Product')) },
              { key: 'qty', label: 'Qty', align: 'right', render: (x) => digits(x.qty) },
              { key: 'revenue', label: 'Revenue', align: 'right', render: (x) => fmtToman(x.revenue) },
            ]} />
        </div>
      </Card>
    </div>
  )
}

/** Visit days per owner: invoices + completed appointments. */
function visitsByOwner(d) {
  const petOwner = Object.fromEntries(d.pets.map((p) => [p.id, p.ownerId]))
  const m = {}
  const add = (oid, day) => { if (oid && day) (m[oid] = m[oid] || []).push(day) }
  d.invoices.filter((i) => !i.archived).forEach((i) => add(i.ownerId, toIsoDay(i.dateIso)))
  d.appointments.filter((a) => !a.archived && a.status === 'Completed').forEach((a) => add(petOwner[a.petId], toIsoDay(a.dateIso)))
  Object.values(m).forEach((arr) => arr.sort())
  return m
}

function Clients({ d, range, period }) {
  const { t, digits } = usePrefs()
  const [messaging, setMessaging] = useState(null)
  const c = useMemo(() => {
    const visits = visitsByOwner(d)
    const ownerList = d.owners.filter((o) => !o.archived)
    const active = ownerList.filter((o) => (visits[o.id] || []).some((v) => inRange(v, range)))
    const fresh = active.filter((o) => (visits[o.id] || [])[0] >= range.from)
    const prev = range.prevFrom ? ownerList.filter((o) => (visits[o.id] || []).some((v) => v >= range.prevFrom && v < range.prevTo)) : []
    const kept = prev.filter((o) => active.includes(o))
    const yearAgo = isoDay(new Date(Date.now() - 365 * 86400000))
    const lapsed = ownerList.map((o) => ({ ...o, last: (visits[o.id] || []).slice(-1)[0] }))
      .filter((o) => o.last && o.last < yearAgo).sort((a, b) => b.last.localeCompare(a.last))
    return { active: active.length, fresh: fresh.length, returning: active.length - fresh.length, retention: prev.length ? Math.round((kept.length / prev.length) * 100) : null, prevCount: prev.length, lapsed }
  }, [d, range])
  const petsOf = (oid) => d.pets.filter((p) => p.ownerId === oid && !p.archived)
  return (
    <div className="space-y-4" data-tour="reports-content">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <MetricCard label={t('Active clients')} value={digits(c.active)} icon={Users} hint={t('Visited in this period')} />
        <MetricCard label={t('New clients')} value={digits(c.fresh)} icon={UserPlus} hint={t('First visit in this period')} />
        <MetricCard label={t('Returning clients')} value={digits(c.returning)} icon={Repeat} />
        <MetricCard label={t('Retention')} value={c.retention == null ? '—' : `${digits(c.retention)}%`} icon={TrendingUp}
          hint={period === 'all' ? t('Pick a period to compare') : t('of {n} clients from the previous period came back', { n: digits(c.prevCount) })} />
      </div>
      <Card className="p-0">
        <div className="border-b border-line px-5 py-3.5">
          <div className="text-section font-semibold text-ink-900">{t('Lapsed clients')}</div>
          <div className="text-caption text-ink-450">{t('No visit for more than a year — worth a call or message')}</div>
        </div>
        <div className="p-2">
          <DataTable rows={c.lapsed} rowLabel={(o) => ownerName(o)} initialSort={{ key: 'last', dir: 'desc' }}
            empty={<EmptyState compact title="No lapsed clients." />}
            columns={[
              { key: 'name', label: 'Owner', primary: true, render: (o) => ownerName(o) },
              { key: 'pets', label: 'Patients', sortable: false, render: (o) => petsOf(o.id).map((p) => p.name).join(', ') || '—' },
              { key: 'phone', label: 'Phone', render: (o) => o.phone ? <PhoneText value={o.phone} /> : '—' },
              { key: 'last', label: 'Last visit', sortValue: (o) => o.last, render: (o) => <DateText value={o.last} /> },
              { key: 'msg', label: '', sortable: false, mobile: false, render: (o) => petsOf(o.id)[0] && <Button size="sm" variant="ghost" icon={MessageSquareText} onClick={(e) => { e.stopPropagation(); setMessaging(petsOf(o.id)[0].id) }}>Message</Button> },
            ]} />
        </div>
      </Card>
      {messaging && <ComposeModal petId={messaging} onClose={() => setMessaging(null)} onSaved={() => setMessaging(null)} />}
    </div>
  )
}

function Debtors({ d }) {
  const { t, digits } = usePrefs()
  const [messaging, setMessaging] = useState(null)
  const rows = useMemo(() => {
    const m = {}
    d.invoices.filter((i) => !i.archived && (i.balance || 0) > 0).forEach((i) => {
      const e = m[i.ownerId] || (m[i.ownerId] = { ownerId: i.ownerId, total: 0, count: 0, oldest: null, petId: i.petId })
      e.total += i.balance; e.count += 1
      const day = toIsoDay(i.dateIso)
      if (day && (!e.oldest || day < e.oldest)) e.oldest = day
    })
    const ownerById = Object.fromEntries(d.owners.map((o) => [o.id, o]))
    const today = Date.now()
    return Object.values(m).map((e) => ({ ...e, owner: ownerById[e.ownerId], days: e.oldest ? Math.floor((today - new Date(e.oldest)) / 86400000) : 0 }))
      .sort((a, b) => b.total - a.total)
  }, [d])
  const total = rows.reduce((s, r) => s + r.total, 0)
  return (
    <div className="space-y-4" data-tour="reports-content">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <MetricCard label={t('Owed to the clinic')} value={fmtToman(total)} icon={Clock3} tone={total ? 'var(--sev-moderate)' : undefined} />
        <MetricCard label={t('Clients owing')} value={digits(rows.length)} icon={Users} />
        <MetricCard label={t('Over 30 days')} value={fmtToman(rows.filter((r) => r.days > 30).reduce((s, r) => s + r.total, 0))} icon={Clock3} />
        <MetricCard label={t('Over 90 days')} value={fmtToman(rows.filter((r) => r.days > 90).reduce((s, r) => s + r.total, 0))} icon={Clock3} tone="var(--sev-severe)" />
      </div>
      <Card className="p-2">
        <DataTable rows={rows} rowKey={(r) => r.ownerId} rowLabel={(r) => ownerName(r.owner)} initialSort={{ key: 'total', dir: 'desc' }}
          empty={<EmptyState compact title="Nobody owes the clinic money." />}
          columns={[
            { key: 'owner', label: 'Owner', primary: true, sortValue: (r) => ownerName(r.owner), render: (r) => ownerName(r.owner) || '—' },
            { key: 'phone', label: 'Phone', render: (r) => r.owner?.phone ? <PhoneText value={r.owner.phone} /> : '—' },
            { key: 'count', label: 'Invoices', align: 'right', render: (r) => digits(r.count) },
            { key: 'days', label: 'Oldest', align: 'right', sortValue: (r) => r.days, render: (r) => <span className={r.days > 90 ? 'text-sev-severe' : r.days > 30 ? 'text-sev-moderate' : ''}>{t('{n} days', { n: digits(r.days) })}</span> },
            { key: 'total', label: 'Balance', align: 'right', sortValue: (r) => r.total, render: (r) => fmtToman(r.total) },
            { key: 'msg', label: '', sortable: false, mobile: false, render: (r) => <Button size="sm" variant="ghost" icon={MessageSquareText} onClick={(e) => { e.stopPropagation(); setMessaging(r.petId) }}>Remind</Button> },
          ]} />
      </Card>
      {messaging && <ComposeModal petId={messaging} onClose={() => setMessaging(null)} onSaved={() => setMessaging(null)} />}
    </div>
  )
}
