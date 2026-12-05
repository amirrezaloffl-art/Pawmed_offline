import { useEffect, useState } from 'react'
import { Plus, Undo2, Wallet } from 'lucide-react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { useCurrentUser } from '../../lib/user.jsx'
import { fmtToman } from '../../lib/format.js'
import { Button } from '../../components/Button.jsx'
import { Field, Input, Select } from '../../components/Field.jsx'
import { Notice } from '../../components/Feedback.jsx'
import { DateText } from '../../components/DateText.jsx'

export const METHODS = [['cash', 'Cash'], ['card', 'Card'], ['transfer', 'Bank transfer'], ['other', 'Other']]
export const METHOD_LABEL = { cash: 'Cash', card: 'Card', transfer: 'Bank transfer', credit: 'Owner credit', other: 'Other' }
export const KIND_LABEL = { payment: 'Payment', refund: 'Refund', deposit: 'Deposit', credit: 'Paid from credit' }

/** Payment history + record payment / refund / pay-from-credit for a saved invoice. */
export function InvoicePayments({ invoice, balance, onChanged }) {
  const { t, digits } = usePrefs()
  const { isAdmin } = useCurrentUser()
  const payments = useApi(`/payments?invoice_id=${invoice.id}&include_voided=true`)
  const credit = useApi(invoice.ownerId ? `/owners/${invoice.ownerId}/credit` : null)
  const [mode, setMode] = useState(null) // payment | refund | credit
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('cash')
  const [reference, setReference] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const avail = credit.data?.credit || 0

  useEffect(() => {
    if (mode === 'payment') setAmount(String(Math.max(balance, 0) || ''))
    else if (mode === 'credit') setAmount(String(Math.min(avail, Math.max(balance, 0)) || ''))
    else setAmount('')
    setErr('')
  }, [mode]) // eslint-disable-line react-hooks/exhaustive-deps

  async function submit() {
    setBusy(true); setErr('')
    try {
      await api.post('/payments', { invoiceId: invoice.id, kind: mode, method: mode === 'credit' ? 'credit' : method, amount: Number(amount) || 0, reference: reference || null })
      setMode(null); setReference('')
      payments.reload(); credit.reload(); onChanged?.()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  async function voidIt(p) {
    if (!window.confirm(t('Void this payment? Use only for mistakes — record a refund for money given back.'))) return
    try { await api.post(`/payments/${p.id}/void`); payments.reload(); credit.reload(); onChanged?.() } catch (e) { setErr(e.message) }
  }

  const rows = payments.data || []
  return (
    <div className="rounded-control border border-line">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
        <span className="text-caption font-medium uppercase tracking-wide text-ink-450">{t('Payments')}</span>
        <span className="flex flex-wrap gap-1">
          {balance > 0 && <Button size="sm" variant="ghost" icon={Plus} onClick={() => setMode('payment')}>Record payment</Button>}
          {balance > 0 && avail > 0 && <Button size="sm" variant="ghost" icon={Wallet} onClick={() => setMode('credit')}>{t('Use credit ({n})', { n: fmtToman(avail) })}</Button>}
          {invoice.amountPaid > 0 && <Button size="sm" variant="ghost" icon={Undo2} onClick={() => setMode('refund')}>Refund</Button>}
        </span>
      </div>
      {rows.length === 0 ? <div className="px-3 py-3 text-caption text-ink-450">{t('No payments yet.')}</div> : (
        <ul>
          {rows.map((p) => (
            <li key={p.id} className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 border-b border-line px-3 py-2 text-sm last:border-b-0 ${p.voided ? 'opacity-50 line-through' : ''}`}>
              <span className="text-ink-450 tnum"><DateText value={p.atIso} /> {digits((p.atIso || '').slice(11, 16))}</span>
              <span className="text-ink-900">{t(KIND_LABEL[p.kind] || p.kind)} · {t(METHOD_LABEL[p.method] || p.method)}{p.reference ? ` · ${p.reference}` : ''}</span>
              <span className="text-caption text-ink-450">{p.by || ''}</span>
              <span className={`ms-auto font-medium tnum ${p.amount < 0 ? 'text-sev-moderate' : 'text-ink-900'}`}>{p.amount < 0 ? '−' : ''}{fmtToman(Math.abs(p.amount))}</span>
              {isAdmin && !p.voided && <button type="button" onClick={() => voidIt(p)} className="text-caption text-ink-450 underline-offset-2 hover:text-sev-severe hover:underline">{t('Void')}</button>}
            </li>
          ))}
        </ul>
      )}
      {mode && (
        <div className="grid gap-3 border-t border-line bg-sunken p-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
          <Field label={mode === 'refund' ? 'Refund amount' : 'Amount'} unit="Toman"><Input numeric noStepper value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          {mode !== 'credit' ? (
            <Field label="Method">
              <Select value={method} onChange={(e) => setMethod(e.target.value)}>{METHODS.map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</Select>
            </Field>
          ) : <div className="text-sm text-ink-450">{t('From owner credit')}</div>}
          <Field label="Reference" hint={method === 'card' ? 'Card slip / terminal no.' : method === 'transfer' ? 'Tracking number' : undefined}>
            <Input value={reference} onChange={(e) => setReference(e.target.value)} dir="ltr" />
          </Field>
          <span className="flex gap-1">
            <Button variant="ghost" onClick={() => setMode(null)}>Cancel</Button>
            <Button onClick={submit} disabled={busy || !(Number(amount) > 0)}>{mode === 'refund' ? t('Refund') : t('Record')}</Button>
          </span>
          {err && <Notice tone="error" className="sm:col-span-4">{err}</Notice>}
        </div>
      )}
    </div>
  )
}
