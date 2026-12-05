import { useEffect, useState } from 'react'
import { ChevronDown, History, ShieldCheck } from 'lucide-react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { useCurrentUser } from '../../lib/user.jsx'
import { Button } from '../../components/Button.jsx'
import { Card } from '../../components/Card.jsx'
import { Field, Input, Select } from '../../components/Field.jsx'
import { EmptyState, Notice, Spinner } from '../../components/Feedback.jsx'
import { DateText } from '../../components/DateText.jsx'
import { Modal } from '../../components/Modal.jsx'

export const TABLE_LABEL = {
  pets: 'Patient', owners: 'Owner', appointments: 'Appointment', medical_records: 'Internal medicine record',
  dept_records: 'Department record', lab_results: 'Lab result', invoices: 'Invoice', invoice_line_items: 'Invoice line',
  payments: 'Payment', estimates: 'Estimate', inventory_items: 'Inventory item', inventory_categories: 'Inventory category',
  vaccines: 'Vaccination', admissions: 'Hospital stay', attachments: 'File', patient_alerts: 'Patient alert',
  controlled_drug_entries: 'Controlled-drug entry', record_templates: 'Template', users: 'User', settings: 'Clinic settings',
  reminder_settings: 'Reminder settings', reminder_messages: 'Reminder', suppliers: 'Supplier', purchase_orders: 'Purchase order',
  stock_lots: 'Stock batch', stock_takes: 'Stock-take', day_closes: 'Day close', services: 'Service', drugs: 'Drug',
  symptoms: 'Symptom', petshop_orders: 'Shop order', branches: 'Branch', prescriptions: 'Prescription',
}
const ACTION = {
  create: { label: 'Created', fg: 'var(--sev-normal)', bg: 'color-mix(in srgb, var(--sev-normal) 15%, transparent)' },
  update: { label: 'Changed', fg: 'var(--action-ink)', bg: 'var(--info-bg)' },
  delete: { label: 'Deleted', fg: 'var(--sev-severe)', bg: 'var(--danger-bg)' },
}
// "weight_kg" → "Weight kg", "data.next_date" → "Next date"
const fieldLabel = (f) => { const k = f.includes('.') ? f.split('.').slice(-1)[0] : f; const s = k.replace(/_iso$/, '').replace(/_id$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1) }
const show = (v) => (v === null || v === undefined || v === '' ? '—' : typeof v === 'boolean' ? (v ? '✓' : '✗') : typeof v === 'object' ? JSON.stringify(v) : String(v))

function Entry({ e, showTable = true }) {
  const { t, digits } = usePrefs()
  const [open, setOpen] = useState(false)
  const a = ACTION[e.action] || ACTION.update
  const fields = Object.entries(e.changes || {})
  return (
    <li className="border-b border-line last:border-b-0">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
        className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-start hover:bg-hover">
        <span className="w-28 shrink-0 text-caption text-ink-450 tnum"><DateText value={e.atIso} /> {digits(e.atIso.slice(11, 16))}</span>
        <span className="rounded-full px-2 py-0.5 text-micro font-medium" style={{ color: a.fg, background: a.bg }}>{t(a.label)}</span>
        <span className="min-w-0 flex-1 truncate text-sm text-ink-900">
          {showTable && <span className="text-ink-450">{t(TABLE_LABEL[e.tableName] || e.tableName)} · </span>}
          {e.label || `#${e.rowId}`}
          {e.action === 'update' && <span className="text-ink-450"> — {fields.slice(0, 3).map(([f]) => t(fieldLabel(f))).join(', ')}{fields.length > 3 ? ` +${fields.length - 3}` : ''}</span>}
        </span>
        <span className="text-caption text-ink-450">{e.actor || t('System')}</span>
        <ChevronDown size={14} className={`text-ink-300 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && fields.length > 0 && (
        <div className="overflow-x-auto px-4 pb-3">
          <table className="w-full min-w-[420px] text-sm">
            <thead><tr className="text-caption text-ink-450"><th className="py-1 text-start font-medium">{t('Field')}</th><th className="py-1 text-start font-medium">{t('Before')}</th><th className="py-1 text-start font-medium">{t('After')}</th></tr></thead>
            <tbody>
              {fields.map(([f, [o, n]]) => (
                <tr key={f} className="align-top">
                  <td className="border-t border-line py-1 pe-3 text-ink-600">{t(fieldLabel(f))}</td>
                  <td className="border-t border-line py-1 pe-3 text-sev-severe [overflow-wrap:anywhere]" dir="auto">{show(o)}</td>
                  <td className="border-t border-line py-1 text-sev-normal [overflow-wrap:anywhere]" dir="auto">{show(n)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </li>
  )
}

/** Full audit trail with filters (Activity log → Audit trail). */
export function AuditTrail() {
  const { t } = usePrefs()
  const [f, setF] = useState({ table: '', actor: '', action: '', from: '', to: '', q: '' })
  const [rows, setRows] = useState(null)
  const [more, setMore] = useState(false)
  const [err, setErr] = useState('')
  const actors = useApi('/audit/actors')
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))

  async function load(append = false) {
    setErr('')
    const p = new URLSearchParams({ limit: '100' })
    Object.entries(f).forEach(([k, v]) => { if (v) p.set(k, v) })
    if (append && rows?.length) p.set('before_id', rows[rows.length - 1].id)
    try {
      const r = await api.get(`/audit?${p}`)
      setRows(append ? [...rows, ...r] : r); setMore(r.length === 100)
    } catch (e) { setErr(e.message); setRows([]) }
  }
  useEffect(() => { load() }, [f.table, f.actor, f.action, f.from, f.to]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Card className="p-0">
      <div className="grid gap-3 border-b border-line p-4 sm:grid-cols-3 lg:grid-cols-6 lg:items-end">
        <Field label="Record type">
          <Select value={f.table} onChange={(e) => set('table', e.target.value)}>
            <option value="">{t('All')}</option>
            {Object.entries(TABLE_LABEL).sort((a, b) => t(a[1]).localeCompare(t(b[1]))).map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}
          </Select>
        </Field>
        <Field label="User">
          <Select value={f.actor} onChange={(e) => set('actor', e.target.value)}>
            <option value="">{t('All')}</option>
            {(actors.data || []).map((a) => <option key={a} value={a}>{a}</option>)}
          </Select>
        </Field>
        <Field label="Change">
          <Select value={f.action} onChange={(e) => set('action', e.target.value)}>
            <option value="">{t('All')}</option>
            {Object.entries(ACTION).map(([k, a]) => <option key={k} value={k}>{t(a.label)}</option>)}
          </Select>
        </Field>
        <Field label="From"><Input type="date" value={f.from} onChange={(e) => set('from', e.target.value)} /></Field>
        <Field label="To"><Input type="date" value={f.to} onChange={(e) => set('to', e.target.value)} /></Field>
        <Field label="Name contains">
          <Input value={f.q} onChange={(e) => set('q', e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') load() }} onBlur={() => load()} />
        </Field>
      </div>
      {err && <Notice tone="error" className="m-3">{err}</Notice>}
      {rows == null ? <Spinner /> : !rows.length ? <EmptyState icon={ShieldCheck} title="No changes match." hint="Every create, edit and delete is recorded here with who made it and the before/after values." /> : (
        <>
          <ul>{rows.map((e) => <Entry key={e.id} e={e} />)}</ul>
          {more && <div className="border-t border-line p-3 text-center"><Button variant="ghost" onClick={() => load(true)}>Load more</Button></div>}
        </>
      )}
    </Card>
  )
}

/** "Change history" button + modal for a single record. Hidden for roles without audit access. */
export function RecordHistory({ table, rowId, label = 'Change history', size = 'sm' }) {
  const { t } = usePrefs()
  const { role } = useCurrentUser()
  const [open, setOpen] = useState(false)
  if (role !== 'admin' && role !== 'vet') return null
  return (
    <>
      <Button size={size} variant="ghost" icon={History} onClick={() => setOpen(true)}>{t(label)}</Button>
      {open && <HistoryModal table={table} rowId={rowId} onClose={() => setOpen(false)} />}
    </>
  )
}

function HistoryModal({ table, rowId, onClose }) {
  const { t } = usePrefs()
  const rows = useApi(`/audit?table=${table}&row_id=${rowId}&limit=200`)
  return (
    <Modal open onClose={onClose} title="Change history" size="lg">
      {rows.loading ? <Spinner /> : rows.error ? <Notice tone="error">{rows.error.status === 403 ? t('Only veterinarians and admins can see the change history.') : rows.error.message}</Notice>
        : !(rows.data || []).length ? <EmptyState compact icon={History} title="No recorded changes yet." hint="Changes are tracked from the moment audit logging was switched on." />
          : <ul className="-mx-4 sm:-mx-5">{rows.data.map((e) => <Entry key={e.id} e={e} showTable={false} />)}</ul>}
    </Modal>
  )
}
