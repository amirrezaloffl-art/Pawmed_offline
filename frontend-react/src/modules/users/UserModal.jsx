import { useEffect, useState } from 'react'
import { useBranches } from '../../lib/branch.jsx'
import { api } from '../../lib/api.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { ROLES, ROLE_LABEL } from '../../lib/user.jsx'
import { Modal } from '../../components/Modal.jsx'
import { Button } from '../../components/Button.jsx'
import { Field, Input, Select, Checkbox } from '../../components/Field.jsx'
import { Notice } from '../../components/Feedback.jsx'
import { useTourOnce } from '../../lib/tour.jsx'

export function UserModal({ open, member, onClose, onSaved }) {
  const { t } = usePrefs()
  const editing = !!member
  useTourOnce('user-form', open && !editing)
  const [form, setForm] = useState(null)
  const { branches } = useBranches()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setErr('') }

  useEffect(() => {
    if (!open) return
    setErr('')
    setForm({
      username: member?.username || '',
      displayName: member?.displayName || '',
      role: member?.role || 'receptionist',
      password: '',
      isActive: member ? member.isActive : true,
      branchId: member?.branchId ? String(member.branchId) : '',
    })
  }, [open, member])

  if (!form) return null

  async function save() {
    setErr('')
    if (!editing && !form.username.trim()) return setErr('Username is required.')
    if (!editing && (form.password || '').length < 4) return setErr('Password must be at least 4 characters.')
    setBusy(true)
    try {
      if (editing) {
        const body = { displayName: form.displayName.trim() || null, role: form.role, isActive: form.isActive, branchId: form.branchId ? Number(form.branchId) : null }
        if (form.password) body.password = form.password
        await api.put(`/users/${member.id}`, body)
      } else {
        await api.post('/users', {
          username: form.username.trim(), password: form.password,
          displayName: form.displayName.trim() || null, role: form.role, branchId: form.branchId ? Number(form.branchId) : null,
        })
      }
      onSaved?.()
    } catch (e) {
      setErr(e.message || 'Could not save.')
    } finally { setBusy(false) }
  }

  return (
    <Modal open={open} onClose={onClose} title={editing ? 'Edit team member' : 'Add team member'}
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Add member'}</Button>
      </>}>
      <div className="space-y-4">
        {err && <Notice tone="error">{t(err)}</Notice>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name"><Input autoFocus value={form.displayName} onChange={(e) => set('displayName', e.target.value)} /></Field>
          <Field label="Username" required>
            <Input value={form.username} onChange={(e) => set('username', e.target.value)} disabled={editing} autoComplete="off" />
          </Field>
          <Field label="Role">
            <Select value={form.role} onChange={(e) => set('role', e.target.value)}>
              {ROLES.map((r) => <option key={r} value={r}>{t(ROLE_LABEL[r])}</option>)}
            </Select>
          </Field>
          <Field label={editing ? 'New password' : 'Password'} hint={editing ? 'Leave blank to keep the current password' : undefined} required={!editing}>
            <Input type="password" value={form.password} onChange={(e) => set('password', e.target.value)} autoComplete="new-password" />
          </Field>
          {branches.length > 0 && (
            <Field label="Home branch" hint="Their devices start in this branch">
              <Select value={form.branchId} onChange={(e) => set('branchId', e.target.value)}>
                <option value="">{t('— Any —')}</option>
                {branches.filter((b) => b.active).map((b) => <option key={b.id} value={String(b.id)}>{b.name}</option>)}
              </Select>
            </Field>
          )}
        </div>
        {editing && (
          <Checkbox label={t('Active')} hint={t('Inactive members can’t sign in.')} checked={form.isActive} onChange={(v) => set('isActive', v)} />
        )}
      </div>
    </Modal>
  )
}
