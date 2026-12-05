import { useMemo, useState } from 'react'
import { Banknote, CreditCard, Landmark, Lock, PiggyBank, Printer, Unlock, Wallet } from 'lucide-react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { useCurrentUser } from '../../lib/user.jsx'
import { usePageMeta } from '../../shell/crumbs.jsx'
import { fmtToman, ownerName } from '../../lib/format.js'
import { isoDay } from '../../lib/calendar.js'
import { PageHeader, LoadError } from '../../components/PageHeader.jsx'
import { Card, MetricCard } from '../../components/Card.jsx'
import { Button } from '../../components/Button.jsx'
import { Field, Input, Select, SegmentedControl, Textarea } from '../../components/Field.jsx'
import { EmptyState, Notice, Spinner } from '../../components/Feedback.jsx'
import { DateText } from '../../components/DateText.jsx'
import { Modal } from '../../components/Modal.jsx'
import { Paper, PrintPreview, S, RULE } from '../documents/Paper.jsx'
import { KIND_LABEL, METHODS, METHOD_LABEL } from '../billing/InvoicePayments.jsx'
import { useBranches } from '../../lib/branch.jsx'

const ICON = { cash: Banknote, card: CreditCard, transfer: Landmark, other: Wallet }

export default function CashDesk() {
  usePageMeta('Cash desk', [{ label: 'Cash desk' }])
  const { t, digits } = usePrefs()
  const { isAdmin } = useCurrentUser()
  const { multi, currentName } = useBranches()
  const [day, setDay] = useState(isoDay(new Date()))
  const [tab, setTab] = useState('day')
  const [closing, setClosing] = useState(false)
  const [deposit, setDeposit] = useState(false)
  const [printing, setPrinting] = useState(false)
  const summary = useApi(`/cash-desk/day?day=${day}`)
  const closes = useApi(tab === 'history' ? '/day-closes' : null)
  const invoices = useApi('/invoices')
  const owners = useApi('/owners')
  const settings = useApi(printing ? '/settings' : null)
  const invById = useMemo(() => Object.fromEntries((invoices.data || []).map((i) => [i.id, i])), [invoices.data])
  const ownerById = useMemo(() => Object.fromEntries((owners.data || []).map((o) => [o.id, o])), [owners.data])
  const s = summary.data
  const closed = s?.closed

  async function reopen() {
    if (!window.confirm(t('Reopen this day? Its cash count will be discarded.'))) return
    await api.del(`/day-closes/${day}`); summary.reload()
  }

  return (
    <div className="anim-fade">
      <PageHeader title="Cash desk" subtitle={multi ? t('Till of {branch} — switch branch in the top bar to count another till', { branch: currentName }) : 'Takings by payment method and the end-of-day cash count'}
        actions={<>
          <Button variant="secondary" icon={PiggyBank} onClick={() => setDeposit(true)}>Owner deposit</Button>
          {tab === 'day' && s && <Button variant="secondary" icon={Printer} onClick={() => setPrinting(true)}>Day report</Button>}
          {tab === 'day' && s && !closed && <Button icon={Lock} onClick={() => setClosing(true)}>Close day</Button>}
        </>} />

      <div data-tour="cashdesk-tabs" className="mb-4 flex flex-wrap items-end gap-3">
        <SegmentedControl value={tab} onChange={setTab} label="Cash desk" items={[{ value: 'day', label: 'Day' }, { value: 'history', label: 'Closed days' }]} />
        {tab === 'day' && <Field label="Day" className="w-44"><Input type="date" value={day} onChange={(e) => setDay(e.target.value || isoDay(new Date()))} /></Field>}
      </div>

      {tab === 'day' ? (summary.loading ? <Spinner /> : summary.error ? <LoadError error={summary.error} onRetry={summary.reload} /> : (
        <>
          {closed && (
            <Notice className="mb-4" tone={closed.difference === 0 ? 'info' : 'warn'}
              title={t('Day closed by {who}', { who: closed.closedBy || '—' })}
              action={isAdmin && <Button size="sm" variant="ghost" icon={Unlock} onClick={reopen}>Reopen</Button>}>
              {t('Cash expected {e}, counted {c}, difference {d}.', { e: fmtToman(closed.expectedCash), c: fmtToman(closed.countedCash), d: fmtToman(closed.difference) })}
              {closed.notes ? ` ${closed.notes}` : ''}
            </Notice>
          )}
          <div data-tour="cashdesk-metrics" className="mb-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
            <MetricCard label={t('Takings')} value={fmtToman(s.takings)} hint={t('{n} payments', { n: digits(s.count) })} />
            {METHODS.map(([k, l]) => <MetricCard key={k} label={t(l)} value={fmtToman(s.totals[k] || 0)} icon={ICON[k]} />)}
          </div>
          {s.refunds > 0 && <Notice tone="warn" className="mb-4">{t('Refunds paid out today: {n}', { n: fmtToman(s.refunds) })}</Notice>}
          <Card data-tour="cashdesk-payments" className="p-0">
            {!s.payments.length ? <EmptyState icon={Wallet} title="No payments on this day." /> : (
              <ul>
                {s.payments.map((p) => {
                  const inv = invById[p.invoiceId]
                  return (
                    <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 border-b border-line px-4 py-2.5 text-sm last:border-b-0">
                      <span className="w-12 text-ink-450 tnum">{digits(p.atIso.slice(11, 16))}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-ink-900">{inv ? inv.invoiceNumber : t(KIND_LABEL[p.kind])} · {ownerName(ownerById[p.ownerId]) || '—'}</span>
                        <span className="block truncate text-caption text-ink-450">{t(KIND_LABEL[p.kind])} · {t(METHOD_LABEL[p.method])}{p.reference ? ` · ${p.reference}` : ''}{p.by ? ` · ${p.by}` : ''}</span>
                      </span>
                      <span className={`font-medium tnum ${p.amount < 0 ? 'text-sev-moderate' : p.method === 'credit' ? 'text-ink-450' : 'text-ink-900'}`}>
                        {p.amount < 0 ? '−' : ''}{fmtToman(Math.abs(p.amount))}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
          {s.payments.some((p) => p.method === 'credit') && <p className="mt-2 text-caption text-ink-450">{t('Payments from owner credit are listed but not counted in takings — that money was received as a deposit earlier.')}</p>}
        </>
      )) : (
        <Card className="p-0">
          {closes.loading ? <Spinner /> : !(closes.data || []).length ? <EmptyState icon={Lock} title="No closed days yet." /> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead><tr className="text-caption text-ink-450">
                  {['Day', 'Cash', 'Card', 'Bank transfer', 'Counted', 'Difference', 'By'].map((h) => <th key={h} className="border-b border-line px-3 py-2 text-start font-medium">{t(h)}</th>)}
                </tr></thead>
                <tbody>
                  {closes.data.map((c) => (
                    <tr key={c.id} className="cursor-pointer hover:bg-hover" onClick={() => { setDay(c.dayIso); setTab('day') }}>
                      <td className="border-b border-line px-3 py-2 text-ink-900"><DateText value={c.dayIso} /></td>
                      {['cash', 'card', 'transfer'].map((k) => <td key={k} className="border-b border-line px-3 py-2 tnum">{fmtToman(c.totals[k] || 0)}</td>)}
                      <td className="border-b border-line px-3 py-2 tnum">{fmtToman(c.countedCash)}</td>
                      <td className={`border-b border-line px-3 py-2 tnum font-medium ${c.difference < 0 ? 'text-sev-severe' : c.difference > 0 ? 'text-sev-moderate' : 'text-sev-normal'}`}>{fmtToman(c.difference)}</td>
                      <td className="border-b border-line px-3 py-2">{c.closedBy || ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {closing && s && <CloseModal summary={s} onClose={() => setClosing(false)} onDone={() => { setClosing(false); summary.reload() }} />}
      {deposit && <DepositModal owners={owners.data || []} onClose={() => setDeposit(false)} onDone={() => { setDeposit(false); summary.reload() }} />}
      {printing && s && (
        <PrintPreview open title={t('Day report')} onClose={() => setPrinting(false)}>
          <Paper settings={settings.data} title="Day report" meta={day}>
            <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 12 }}>
              <tbody>
                {METHODS.map(([k, l]) => <tr key={k}><td style={S.cell}>{t(l)}</td><td style={{ ...S.cell, textAlign: 'end', fontWeight: 600 }}>{fmtToman(s.totals[k] || 0)}</td></tr>)}
                <tr><td style={{ ...S.cell, fontWeight: 700 }}>{t('Takings')}</td><td style={{ ...S.cell, textAlign: 'end', fontWeight: 700 }}>{fmtToman(s.takings)}</td></tr>
                <tr><td style={S.cell}>{t('Refunds')}</td><td style={{ ...S.cell, textAlign: 'end' }}>{fmtToman(s.refunds)}</td></tr>
                {closed && <>
                  <tr><td style={S.cell}>{t('Cash counted')}</td><td style={{ ...S.cell, textAlign: 'end' }}>{fmtToman(closed.countedCash)}</td></tr>
                  <tr><td style={S.cell}>{t('Difference')}</td><td style={{ ...S.cell, textAlign: 'end', fontWeight: 700 }}>{fmtToman(closed.difference)}</td></tr>
                </>}
              </tbody>
            </table>
            <h2 style={S.h2}>{t('Payments')} ({s.count})</h2>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <tbody>
                {s.payments.map((p) => (
                  <tr key={p.id}>
                    <td style={S.cell}>{p.atIso.slice(11, 16)}</td>
                    <td style={S.cell}>{invById[p.invoiceId]?.invoiceNumber || t(KIND_LABEL[p.kind])}</td>
                    <td style={S.cell}>{ownerName(ownerById[p.ownerId]) || ''}</td>
                    <td style={S.cell}>{t(METHOD_LABEL[p.method])}</td>
                    <td style={{ ...S.cell, textAlign: 'end' }}>{p.amount < 0 ? '−' : ''}{fmtToman(Math.abs(p.amount))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ borderTop: `1px solid ${RULE}`, marginTop: 8 }} />
          </Paper>
        </PrintPreview>
      )}
    </div>
  )
}

function CloseModal({ summary, onClose, onDone }) {
  const { t } = usePrefs()
  const [counted, setCounted] = useState('')
  const [notes, setNotes] = useState('')
  const [err, setErr] = useState('')
  const diff = (Number(counted) || 0) - summary.expectedCash
  async function go() {
    setErr('')
    try { await api.post('/day-closes', { dayIso: summary.dayIso, countedCash: Number(counted) || 0, notes: notes || null }); onDone() } catch (e) { setErr(e.message) }
  }
  return (
    <Modal open onClose={onClose} title="Close day" size="sm"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button icon={Lock} onClick={go} disabled={counted === ''}>Close day</Button></>}>
      <div className="space-y-3">
        <div className="flex justify-between text-sm"><span className="text-ink-450">{t('Cash expected in the till')}</span><b className="tnum">{fmtToman(summary.expectedCash)}</b></div>
        <Field label="Cash counted" unit="Toman"><Input numeric noStepper value={counted} onChange={(e) => setCounted(e.target.value)} autoFocus /></Field>
        {counted !== '' && (
          <div className={`text-sm font-medium ${diff === 0 ? 'text-sev-normal' : diff < 0 ? 'text-sev-severe' : 'text-sev-moderate'}`}>
            {diff === 0 ? t('Till balances.') : diff < 0 ? t('Short by {n}', { n: fmtToman(-diff) }) : t('Over by {n}', { n: fmtToman(diff) })}
          </div>
        )}
        <Field label="Notes"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} dir="auto" /></Field>
        {err && <Notice tone="error">{err}</Notice>}
      </div>
    </Modal>
  )
}

function DepositModal({ owners, onClose, onDone }) {
  const { t, phone } = usePrefs()
  const [ownerId, setOwnerId] = useState('')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('cash')
  const [reference, setReference] = useState('')
  const [err, setErr] = useState('')
  const credit = useApi(ownerId ? `/owners/${ownerId}/credit` : null)
  const sorted = useMemo(() => [...owners].filter((o) => !o.archived).sort((a, b) => ownerName(a).localeCompare(ownerName(b))), [owners])
  async function go() {
    setErr('')
    try {
      await api.post('/payments', { ownerId: Number(ownerId), kind: 'deposit', method, amount: Number(amount) || 0, reference: reference || null })
      onDone()
    } catch (e) { setErr(e.message) }
  }
  return (
    <Modal open onClose={onClose} title="Owner deposit"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button icon={PiggyBank} onClick={go} disabled={!ownerId || !(Number(amount) > 0)}>Record deposit</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Owner" required className="sm:col-span-2" hint={credit.data ? t('Current credit: {n}', { n: fmtToman(credit.data.credit) }) : 'Money paid in advance, used later on invoices'}>
          <Select value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
            <option value="">{t('— Select owner —')}</option>
            {sorted.map((o) => <option key={o.id} value={o.id}>{ownerName(o)}{o.phone ? ` · ${phone(o.phone)}` : ''}</option>)}
          </Select>
        </Field>
        <Field label="Amount" unit="Toman"><Input numeric noStepper value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label="Method">
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>{METHODS.map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</Select>
        </Field>
        <Field label="Reference" className="sm:col-span-2"><Input value={reference} onChange={(e) => setReference(e.target.value)} dir="ltr" /></Field>
      </div>
      {err && <Notice tone="error" className="mt-3">{err}</Notice>}
      <p className="mt-3 text-caption text-ink-450">{t('Use the deposit on an invoice with “Use credit” in its Payments section.')}</p>
    </Modal>
  )
}
