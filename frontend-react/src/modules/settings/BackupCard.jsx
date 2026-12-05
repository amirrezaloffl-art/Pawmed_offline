import { useRef, useState } from 'react'
import { Download, Upload, DatabaseBackup, Check } from 'lucide-react'
import { api } from '../../lib/api.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { Card } from '../../components/Card.jsx'
import { Button } from '../../components/Button.jsx'
import { Notice } from '../../components/Feedback.jsx'
import { DateText } from '../../components/DateText.jsx'

const pad = (n) => String(n).padStart(2, '0')

// Merge an entity's active + archived rows (deduped by id) for a complete backup.
async function allRows(path) {
  const sep = path.includes('?') ? '&' : '?'
  const [active, archived] = await Promise.all([
    api.get(path).catch(() => []),
    api.get(`${path}${sep}archived=true`).catch(() => []),
  ])
  const byId = {}
  ;[...(active || []), ...(archived || [])].forEach((r) => { if (r && r.id != null) byId[r.id] = r })
  return Object.values(byId)
}

async function gather() {
  const [settings, owners, pets, services, symptoms, drugs, inventory, appointments, medicalRecords, invoices, vaccines, activityLog] =
    await Promise.all([
      api.get('/settings').catch(() => ({})),
      allRows('/owners'),   // archived owners too, or their pets would be skipped on restore
      allRows('/pets'),
      api.get('/services').catch(() => []),
      api.get('/symptoms').catch(() => []),
      api.get('/drugs').catch(() => []),
      api.get('/inventory').catch(() => ({ categories: [], items: [] })),
      allRows('/appointments'),
      allRows('/medical-records'),
      allRows('/invoices'),
      allRows('/vaccines'),
      api.get('/activity-log?limit=1000').catch(() => []),
    ])
  return { version: 2, exportedAt: new Date().toISOString(), settings, owners, pets, services, symptoms, drugs, inventory, appointments, medicalRecords, invoices, vaccines, activityLog }
}

export function BackupCard({ lastBackupAt, onBackup }) {
  const { t } = usePrefs()
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState(null) // { tone, text }
  const fileRef = useRef(null)

  async function backup() {
    setBusy('backup'); setMsg(null)
    try {
      const payload = await gather()
      const res = await api.post('/backup/save', payload).catch(() => null)
      await api.post('/settings/backup-timestamp', {}).catch(() => {})
      // Also offer a local download.
      try {
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        const now = new Date()
        a.href = url
        a.download = `pawmed-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`
        document.body.appendChild(a); a.click(); a.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      } catch { /* download may be blocked in the desktop shell */ }
      setMsg({ tone: 'info', text: res?.filename ? t('Backup saved to {name}', { name: res.filename }) : t('Backup created.') })
      onBackup?.()
    } catch (e) {
      setMsg({ tone: 'error', text: e.message || t('Backup failed.') })
    } finally { setBusy('') }
  }

  async function onFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!window.confirm(t('Restore merges the backup into the current data. Continue?'))) return
    setBusy('restore'); setMsg(null)
    try {
      const text = await file.text()
      const payload = JSON.parse(text)
      const res = await api.post('/restore', payload)
      const c = res?.counts || {}
      setMsg({ tone: 'info', text: t('Restored: {pets} patients, {invoices} invoices, {records} records.', { pets: c.pets ?? 0, invoices: c.invoices ?? 0, records: c.records ?? 0 }) + (res?.skippedInvoices ? ' ' + t('{n} invoices were already here and were skipped.', { n: res.skippedInvoices }) : '') })
    } catch (e2) {
      setMsg({ tone: 'error', text: e2.message || t('Restore failed — is this a valid backup file?') })
    } finally { setBusy('') }
  }

  return (
    <Card className="p-5" data-tour="settings-backup">
      <div className="mb-4 flex items-center gap-2 border-b border-line pb-2">
        <DatabaseBackup size={16} className="text-action-ink" aria-hidden />
        <span className="text-caption font-medium uppercase tracking-wide text-ink-450">{t('Data & backup')}</span>
      </div>

      <p className="text-sm text-ink-450">
        {t('Export owners, patients, visits, invoices and stock to a file, e.g. to move them to another PC. For a complete backup of everything (lab, hospital, payments, attachments, users), use the snapshots below.')}
      </p>
      <div className="mt-2 text-caption text-ink-450">
        {lastBackupAt
          ? <>{t('Last backup')}: <DateText value={lastBackupAt} mode="long" /></>
          : t('No backup yet.')}
      </div>

      {msg && <Notice tone={msg.tone} className="mt-3">{msg.text}</Notice>}

      <div className="mt-4 flex flex-wrap gap-2">
        <Button icon={Download} onClick={backup} disabled={!!busy}>{busy === 'backup' ? t('Backing up…') : t('Back up now')}</Button>
        <Button variant="secondary" icon={Upload} onClick={() => fileRef.current?.click()} disabled={!!busy}>{busy === 'restore' ? t('Restoring…') : t('Restore from file')}</Button>
        <input ref={fileRef} type="file" accept="application/json,.json" onChange={onFile} className="hidden" />
      </div>
      {msg?.tone !== 'error' && busy === '' && lastBackupAt && (
        <div className="mt-2 inline-flex items-center gap-1.5 text-caption text-sev-normal"><Check size={13} /> {t('Backups keep your data safe.')}</div>
      )}
    </Card>
  )
}
