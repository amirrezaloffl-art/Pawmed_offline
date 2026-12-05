import { useMemo, useState } from 'react'
import { FileStack, Plus, Save, Trash2, Zap } from 'lucide-react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { usePageMeta } from '../../shell/crumbs.jsx'
import { PageHeader, LoadError } from '../../components/PageHeader.jsx'
import { Card } from '../../components/Card.jsx'
import { Button } from '../../components/Button.jsx'
import { Field, Input, SegmentedControl, Textarea } from '../../components/Field.jsx'
import { EmptyState, Notice, Spinner } from '../../components/Feedback.jsx'
import { Modal } from '../../components/Modal.jsx'
import { deptSchema, labSchema } from '../documents/recordSchema.js'
import { loadTemplates } from './snippets.js'

function scopeLabel(scope, t) {
  if (scope === 'internal') return t('Internal medicine')
  const d = deptSchema(scope)
  if (d.schema.sections.length) return t(d.title)
  const l = labSchema(scope)
  return l.schema.sections.length ? `${t('Laboratory')} — ${t(l.title)}` : scope
}

export default function Templates() {
  usePageMeta('Templates', [{ label: 'Templates' }])
  const { t } = usePrefs()
  const [tab, setTab] = useState('snippet')
  const [editing, setEditing] = useState(null)
  const list = useApi('/templates')
  const rows = list.data || []
  const snippets = rows.filter((x) => x.scope === 'snippet')
  const forms = rows.filter((x) => x.scope !== 'snippet')
  const reload = () => { list.reload(); loadTemplates(true) }

  return (
    <div className="anim-fade">
      <PageHeader title="Templates" subtitle="Quick text and pre-filled record forms"
        actions={tab === 'snippet' && <Button icon={Plus} onClick={() => setEditing('new')}>New quick text</Button>} />
      <SegmentedControl value={tab} onChange={setTab} label="Templates" className="mb-4"
        items={[{ value: 'snippet', label: 'Quick text', count: snippets.length }, { value: 'forms', label: 'Record templates', count: forms.length }]} />

      {list.loading ? <Card><Spinner /></Card> : list.error ? <Card><LoadError error={list.error} onRetry={list.reload} /></Card>
        : tab === 'snippet' ? (
          <>
            <Notice className="mb-4" title={t('How quick text works')}>{t('In any text box, type ; followed by the shortcut and a space — e.g. ;fever — and it is replaced by the saved text.')}</Notice>
            <Card className="p-0" data-tour="templates-list">
              {!snippets.length ? <EmptyState icon={Zap} title="No quick text yet." hint="Save phrases you type often — exam findings, advice, discharge notes." action={<Button icon={Plus} onClick={() => setEditing('new')}>New quick text</Button>} /> : (
                <ul>{snippets.map((s) => (
                  <li key={s.id}>
                    <button type="button" onClick={() => setEditing(s)} className="flex w-full items-start gap-3 border-b border-line px-4 py-3 text-start last:border-b-0 hover:bg-hover">
                      <span className="shrink-0 rounded-control bg-sunken px-2 py-0.5 font-mono text-sm text-action-ink" dir="ltr">;{s.shortcut}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-ink-900">{s.name}</span>
                        <span className="line-clamp-2 block text-caption text-ink-450" dir="auto">{s.body}</span>
                      </span>
                    </button>
                  </li>
                ))}</ul>
              )}
            </Card>
          </>
        ) : (
          <Card className="p-0" data-tour="templates-list">
            {!forms.length ? <EmptyState icon={FileStack} title="No record templates yet." hint="Open a department record, fill it in, then use “Save as template” next to the date." /> : (
              <ul>{forms.map((f) => (
                <li key={f.id} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-ink-900">{f.name}</span>
                    <span className="block text-caption text-ink-450">{scopeLabel(f.scope, t)} · {t('{n} fields', { n: Object.keys(f.fields || {}).length })}</span>
                  </span>
                  <Button size="sm" variant="ghost" icon={Trash2} aria-label={t('Delete')}
                    onClick={async () => { if (window.confirm(t('Delete this template?'))) { await api.del(`/templates/${f.id}`); reload() } }} />
                </li>
              ))}</ul>
            )}
          </Card>
        )}

      {editing && <SnippetModal s={editing === 'new' ? null : editing} taken={snippets.filter((x) => x !== editing).map((x) => x.shortcut?.toLowerCase())}
        onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload() }} />}
    </div>
  )
}

function SnippetModal({ s, taken, onClose, onSaved }) {
  const { t } = usePrefs()
  const [f, setF] = useState({ name: s?.name || '', shortcut: s?.shortcut || '', body: s?.body || '' })
  const [err, setErr] = useState('')
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  const sc = f.shortcut.replace(/^;/, '').trim()
  const clash = useMemo(() => sc && taken.includes(sc.toLowerCase()), [sc, taken])
  const valid = f.name.trim() && /^[\p{L}\p{N}_-]{1,40}$/u.test(sc) && f.body.trim() && !clash

  async function save() {
    setErr('')
    const body = { scope: 'snippet', name: f.name.trim(), shortcut: sc, body: f.body, fields: {} }
    try { s ? await api.put(`/templates/${s.id}`, body) : await api.post('/templates', body); onSaved() } catch (e) { setErr(e.message) }
  }
  async function remove() { if (window.confirm(t('Delete this quick text?'))) { await api.del(`/templates/${s.id}`); onSaved() } }

  return (
    <Modal open onClose={onClose} title={s ? 'Edit quick text' : 'New quick text'}
      footer={<>
        {s && <Button variant="ghost" icon={Trash2} className="me-auto text-sev-severe" onClick={remove}>Delete</Button>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button icon={Save} onClick={save} disabled={!valid}>Save</Button>
      </>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" required><Input value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Normal exam" /></Field>
        <Field label="Shortcut" required error={clash ? 'That shortcut is already used' : undefined} hint="Letters, numbers, - or _">
          <Input value={f.shortcut} onChange={(e) => set('shortcut', e.target.value.replace(/\s/g, ''))} dir="ltr" placeholder="normal" />
        </Field>
        <Field label="Text" required className="sm:col-span-2"><Textarea rows={6} value={f.body} onChange={(e) => set('body', e.target.value)} dir="auto" /></Field>
      </div>
      {err && <Notice tone="error" className="mt-3">{err}</Notice>}
    </Modal>
  )
}
