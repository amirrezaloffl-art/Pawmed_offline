import { useState } from 'react'
import { Building2, Plus } from 'lucide-react'
import { api } from '../../lib/api.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { useBranches } from '../../lib/branch.jsx'
import { Card } from '../../components/Card.jsx'
import { Button } from '../../components/Button.jsx'
import { Checkbox, Field, Input, Textarea } from '../../components/Field.jsx'
import { Notice } from '../../components/Feedback.jsx'
import { Modal } from '../../components/Modal.jsx'

/** Admin: clinic locations. With one branch nothing changes in the app; a second switches on branch controls. */
export function BranchesCard() {
  const { t, phone } = usePrefs()
  const { branches, reload, current } = useBranches()
  const [editing, setEditing] = useState(null)
  return (
    <Card className="p-5" data-tour="settings-branches">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-caption font-medium uppercase tracking-wide text-ink-450"><Building2 size={15} />{t('Branches')}</span>
        <Button size="sm" icon={Plus} onClick={() => setEditing('new')}>Add branch</Button>
      </div>
      <p className="mb-3 text-sm text-ink-450">{t('Patients, owners and stock are shared. Appointments, invoices, payments, hospital stays and the cash desk are kept per branch. Branch controls appear once there are two or more branches.')}</p>
      {!branches.length ? <div className="text-sm text-ink-450">{t('Single location — no branches set up.')}</div> : (
        <ul className="rounded-control border border-line">
          {branches.map((b) => (
            <li key={b.id}>
              <button type="button" onClick={() => setEditing(b)} className="flex w-full items-center gap-3 border-b border-line px-3 py-2.5 text-start last:border-b-0 hover:bg-hover">
                <span className="min-w-0 flex-1">
                  <span className={`block font-medium ${b.active ? 'text-ink-900' : 'text-ink-300 line-through'}`}>{b.name}</span>
                  {(b.address || b.phone) && <span className="block truncate text-caption text-ink-450">{[b.address, phone(b.phone)].filter(Boolean).join(' · ')}</span>}
                </span>
                {String(b.id) === String(current) && <span className="rounded-full bg-action-soft px-2 py-0.5 text-micro font-medium text-action-ink">{t('This device')}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {editing && <BranchModal b={editing === 'new' ? null : editing} first={!branches.length} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload() }} />}
    </Card>
  )
}

function BranchModal({ b, first, onClose, onSaved }) {
  const { t } = usePrefs()
  const [f, setF] = useState({ name: b?.name || '', address: b?.address || '', phone: b?.phone || '', active: b ? b.active : true })
  const [err, setErr] = useState('')
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  async function save() {
    setErr('')
    try { b ? await api.put(`/branches/${b.id}`, f) : await api.post('/branches', f); onSaved() } catch (e) { setErr(e.message) }
  }
  return (
    <Modal open onClose={onClose} title={b ? 'Edit branch' : 'Add branch'}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={!f.name.trim()}>Save</Button></>}>
      {first && !b && <Notice className="mb-3">{t('This first branch becomes the main branch: all existing appointments, invoices, payments and stays are assigned to it.')}</Notice>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" required className="sm:col-span-2"><Input value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Central, Saadat Abad" /></Field>
        <Field label="Phone"><Input value={f.phone} onChange={(e) => set('phone', e.target.value)} dir="ltr" inputMode="tel" /></Field>
        <div className="flex items-end pb-1">{b && <Checkbox label="Active" checked={f.active} onChange={(v) => set('active', v)} />}</div>
        <Field label="Address" className="sm:col-span-2"><Textarea rows={2} value={f.address} onChange={(e) => set('address', e.target.value)} dir="auto" /></Field>
      </div>
      {err && <Notice tone="error" className="mt-3">{err}</Notice>}
    </Modal>
  )
}
