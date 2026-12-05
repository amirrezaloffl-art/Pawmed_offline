import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, BedDouble, Info, OctagonAlert, Pencil, Plus, Trash2, Wallet, Syringe } from 'lucide-react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { fmtToman } from '../../lib/format.js'
import { Button } from '../../components/Button.jsx'
import { Checkbox, Field, Input, Select } from '../../components/Field.jsx'
import { Modal } from '../../components/Modal.jsx'

const SEV = {
  danger: { fg: 'var(--sev-severe)', bg: 'var(--danger-bg)', Icon: OctagonAlert },
  warn: { fg: 'var(--sev-mild)', bg: 'var(--warn-bg)', Icon: AlertTriangle },
  info: { fg: 'var(--action-ink)', bg: 'var(--info-bg)', Icon: Info },
}
const KINDS = [['allergy', 'Allergy'], ['behavior', 'Behaviour'], ['chronic', 'Chronic condition'], ['medical', 'Medical'], ['other', 'Other']]
const today = () => new Date().toISOString().slice(0, 10)

/**
 * Alert strip for a patient: saved alerts + automatic ones (allergies, aggressive,
 * overdue vaccines, unpaid balance, in hospital). `manage` shows the edit button.
 */
export function PatientAlerts({ pet, manage = false, className = '' }) {
  const { t } = usePrefs()
  const alerts = useApi(`/patient-alerts?pet_id=${pet.id}&active=true`)
  const vaccines = useApi(`/vaccines?pet_id=${pet.id}`)
  const invoices = useApi('/invoices')
  const admissions = useApi(`/admissions?pet_id=${pet.id}&status=admitted`)
  const [editing, setEditing] = useState(false)

  const chips = useMemo(() => {
    const out = (alerts.data || []).map((a) => ({ key: `a${a.id}`, sev: a.severity, text: a.text, kind: a.kind }))
    for (const al of pet.allergies || []) if (al) out.push({ key: `al-${al}`, sev: 'danger', text: `${t('Allergy')}: ${al}` })
    if (pet.behavior === 'aggressive') out.push({ key: 'beh', sev: 'danger', text: t('Aggressive — handle with care') })
    const overdue = (vaccines.data || []).filter((v) => !v.archived && /^\d{4}-\d{2}-\d{2}/.test(v.nextDueIso || '') && v.nextDueIso.slice(0, 10) < today())
    // Only the most recent dose of each vaccine counts — a later booster clears the old due date.
    const latest = {}
    for (const v of (vaccines.data || []).filter((x) => !x.archived)) if (!latest[v.name] || (v.dateGivenIso || '') > (latest[v.name].dateGivenIso || '')) latest[v.name] = v
    const due = overdue.filter((v) => latest[v.name]?.id === v.id)
    if (due.length) out.push({ key: 'vac', sev: 'warn', text: `${t('Vaccine overdue')}: ${due.map((v) => v.name).join(', ')}`, icon: Syringe })
    const owed = (invoices.data || []).filter((i) => i.petId === pet.id && !i.archived && i.balance > 0).reduce((s, i) => s + i.balance, 0)
    if (owed > 0) out.push({ key: 'owe', sev: 'warn', text: `${t('Unpaid balance')}: ${fmtToman(owed)}`, icon: Wallet, to: '/billing' })
    const adm = (admissions.data || [])[0]
    if (adm) out.push({ key: 'adm', sev: 'info', text: `${t('In hospital')}${adm.kennel ? ` — ${t('Kennel')} ${adm.kennel}` : ''}`, icon: BedDouble, to: `/hospital/${adm.id}` })
    const rank = { danger: 0, warn: 1, info: 2 }
    return out.sort((a, b) => (rank[a.sev] ?? 3) - (rank[b.sev] ?? 3))
  }, [alerts.data, vaccines.data, invoices.data, admissions.data, pet, t])

  if (!chips.length && !manage) return null
  return (
    <div data-tour="patient-alerts" className={`flex flex-wrap items-center gap-2 ${className}`} role="status" aria-label={t('Patient alerts')}>
      {chips.map((c) => {
        const s = SEV[c.sev] || SEV.warn
        const Icon = c.icon || s.Icon
        const inner = <><Icon size={14} className="shrink-0" aria-hidden /><span className="min-w-0 truncate">{c.text}</span></>
        const cls = 'inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm font-medium'
        const style = { color: s.fg, background: s.bg, borderColor: `color-mix(in srgb, ${s.fg} 30%, transparent)` }
        return c.to
          ? <Link key={c.key} to={c.to} className={`${cls} hover:underline`} style={style}>{inner}</Link>
          : <span key={c.key} className={cls} style={style}>{inner}</span>
      })}
      {manage && (
        <Button size="sm" variant="ghost" icon={chips.length ? Pencil : Plus} onClick={() => setEditing(true)}>
          {chips.length ? t('Alerts') : t('Add alert')}
        </Button>
      )}
      {editing && <AlertsModal petId={pet.id} onClose={() => { setEditing(false); alerts.reload() }} />}
    </div>
  )
}

function AlertsModal({ petId, onClose }) {
  const { t } = usePrefs()
  const list = useApi(`/patient-alerts?pet_id=${petId}`)
  const [f, setF] = useState({ kind: 'medical', text: '', severity: 'warn' })
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  async function add() {
    await api.post('/patient-alerts', { ...f, petId, active: true })
    setF({ kind: 'medical', text: '', severity: 'warn' }); list.reload()
  }
  return (
    <Modal open onClose={onClose} title="Patient alerts" footer={<Button onClick={onClose}>Done</Button>}>
      <p className="mb-3 text-caption text-ink-450">{t('Allergies and aggressive behaviour from the patient file, overdue vaccines, unpaid balances and hospital stays are shown automatically.')}</p>
      <ul className="mb-4 space-y-1.5">
        {(list.data || []).map((a) => (
          <li key={a.id} className="flex items-center gap-2 rounded-control border border-line px-3 py-2">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: (SEV[a.severity] || SEV.warn).fg }} aria-hidden />
            <span className={`min-w-0 flex-1 text-sm ${a.active ? 'text-ink-900' : 'text-ink-300 line-through'}`}>{a.text}</span>
            <Checkbox label="Active" checked={a.active} onChange={async (v) => { await api.put(`/patient-alerts/${a.id}`, { ...a, active: v }); list.reload() }} />
            <button type="button" aria-label={t('Delete')} className="rounded-full p-1.5 text-ink-450 hover:bg-hover hover:text-sev-severe"
              onClick={async () => { await api.del(`/patient-alerts/${a.id}`); list.reload() }}><Trash2 size={14} /></button>
          </li>
        ))}
      </ul>
      <div className="grid gap-3 sm:grid-cols-[1fr_140px_120px_auto] sm:items-end">
        <Field label="New alert"><Input value={f.text} onChange={(e) => set('text', e.target.value)} placeholder="e.g. Diabetic — check glucose before sedation" dir="auto" /></Field>
        <Field label="Type">
          <Select value={f.kind} onChange={(e) => set('kind', e.target.value)}>{KINDS.map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</Select>
        </Field>
        <Field label="Level">
          <Select value={f.severity} onChange={(e) => set('severity', e.target.value)}>
            <option value="danger">{t('High')}</option><option value="warn">{t('Medium')}</option><option value="info">{t('Info')}</option>
          </Select>
        </Field>
        <Button icon={Plus} onClick={add} disabled={!f.text.trim()}>Add</Button>
      </div>
    </Modal>
  )
}
