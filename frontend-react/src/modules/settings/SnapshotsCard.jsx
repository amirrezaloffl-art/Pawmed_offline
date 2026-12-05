import { useState } from 'react'
import { DatabaseBackup, Download, RotateCcw } from 'lucide-react'
import { api } from '../../lib/api.js'
import { isBrowserPreview } from '../../lib/browserRuntime.js'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { Card } from '../../components/Card.jsx'
import { Button } from '../../components/Button.jsx'
import { Notice, Spinner } from '../../components/Feedback.jsx'
import { DateText } from '../../components/DateText.jsx'

const KIND = { auto: 'Automatic', manual: 'Manual', 'pre-restore': 'Before restore' }
const mb = (b) => `${(b / 1048576).toFixed(b > 10485760 ? 0 : 1)} MB`

/** Full-database snapshots (every table + attachments). Admin only. */
export function SnapshotsCard() {
  const { t, digits } = usePrefs()
  const list = useApi('/backup/snapshots')
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState(null)

  async function take() {
    setBusy('take'); setMsg(null)
    try { const s = await api.post('/backup/snapshots'); setMsg({ tone: 'info', text: t('Snapshot saved: {name}', { name: s.name }) }); list.reload() }
    catch (e) { setMsg({ tone: 'error', text: e.message }) } finally { setBusy('') }
  }
  async function download(name) {
    setBusy(name)
    try {
      const r = await api.file(`/backup/snapshots/${encodeURIComponent(name)}`)
      const url = URL.createObjectURL(await r.blob())
      const a = document.createElement('a'); a.href = url; a.download = name; a.click()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
    } catch (e) { setMsg({ tone: 'error', text: e.message }) } finally { setBusy('') }
  }
  async function restore(name) {
    if (!window.confirm(t('Replace ALL current data with this snapshot? A safety snapshot of the current data is taken first.'))) return
    setBusy(name); setMsg(null)
    try {
      const r = await api.post(`/backup/snapshots/${encodeURIComponent(name)}/restore`)
      setMsg({ tone: 'info', text: t('Restored. Safety copy: {name}. Reloading…', { name: r.safetySnapshot }) })
      setTimeout(() => window.location.reload(), 1500)
    } catch (e) { setMsg({ tone: 'error', text: e.message }); setBusy('') }
  }

  const rows = list.data || []
  return (
    <Card className="p-5" data-tour="settings-snapshots">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-caption font-medium uppercase tracking-wide text-ink-450"><DatabaseBackup size={15} />{t('Full snapshots')}</span>
        <Button size="sm" icon={DatabaseBackup} onClick={take} disabled={!!busy}>{busy === 'take' ? t('Saving…') : t('Take snapshot now')}</Button>
      </div>
      <p className="mb-3 text-sm text-ink-450">{t(isBrowserPreview ? 'Create a copy of the test records, settings and files.' : 'A complete copy of every record, setting and attached file. One is taken automatically each day; the last 14 are kept.')}</p>
      {msg && <Notice tone={msg.tone} className="mb-3">{msg.text}</Notice>}
      {list.loading ? <Spinner /> : !rows.length ? <div className="text-sm text-ink-450">{t('No snapshots yet.')}</div> : (
        <ul className="max-h-72 overflow-y-auto rounded-control border border-line">
          {rows.map((s) => (
            <li key={s.name} className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2 text-sm last:border-b-0">
              <span className="min-w-0 flex-1">
                <span className="block text-ink-900"><DateText value={s.createdAtIso} /> {digits(s.createdAtIso.slice(11, 16))}</span>
                <span className="block text-caption text-ink-450">{t(KIND[s.kind] || s.kind)} · {digits(mb(s.sizeBytes))}</span>
              </span>
              <Button size="sm" variant="ghost" icon={Download} disabled={!!busy} onClick={() => download(s.name)}>Download</Button>
              <Button size="sm" variant="ghost" icon={RotateCcw} disabled={!!busy} onClick={() => restore(s.name)}>Restore</Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
