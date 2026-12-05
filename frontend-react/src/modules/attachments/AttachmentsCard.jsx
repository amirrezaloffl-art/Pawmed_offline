import { useEffect, useRef, useState } from 'react'
import { Download, FileText, Image as ImageIcon, Paperclip, Pencil, Trash2, Upload } from 'lucide-react'
import { api, auth, API_BASE } from '../../lib/api.js'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { Card } from '../../components/Card.jsx'
import { Button } from '../../components/Button.jsx'
import { Field, Input, Select } from '../../components/Field.jsx'
import { Notice, Spinner } from '../../components/Feedback.jsx'
import { DateText } from '../../components/DateText.jsx'
import { Modal } from '../../components/Modal.jsx'

export const CATEGORIES = [
  ['xray', 'X-ray'], ['ultrasound', 'Ultrasound'], ['lab', 'Lab report'], ['photo', 'Photo'],
  ['document', 'Document'], ['other', 'Other'],
]
const MAX_MB = 20
const isImage = (m) => /^image\//.test(m || '')
const sizeText = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

/** Fetch an attachment with the auth header and expose it as an object URL. */
export function useBlobUrl(id, enabled = true) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    if (!id || !enabled) return undefined
    let alive = true
    let made = null
    fetch(`${API_BASE}/attachments/${id}/file`, { headers: { Authorization: `Bearer ${auth.get()}` } })
      .then((r) => (r.ok ? r.blob() : null))
      .then((b) => { if (b && alive) { made = URL.createObjectURL(b); setUrl(made) } })
      .catch(() => {})
    return () => { alive = false; if (made) URL.revokeObjectURL(made) }
  }, [id, enabled])
  return url
}

const readAsDataUrl = (file) => new Promise((resolve, reject) => {
  const r = new FileReader()
  r.onload = () => resolve(r.result)
  r.onerror = () => reject(r.error)
  r.readAsDataURL(file)
})

/** Files for a patient (optionally scoped to one record via refType/refId). */
export function AttachmentsCard({ petId, refType, refId, title = 'Files & images', compact = false }) {
  const { t } = usePrefs()
  const q = new URLSearchParams({ pet_id: petId })
  if (refType) q.set('ref_type', refType)
  if (refId) q.set('ref_id', refId)
  const files = useApi(`/attachments?${q}`)
  const input = useRef(null)
  const [category, setCategory] = useState('other')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [viewing, setViewing] = useState(null)
  const [drag, setDrag] = useState(false)

  async function upload(list) {
    const arr = [...(list || [])]
    if (!arr.length) return
    setBusy(true); setErr('')
    try {
      for (const f of arr) {
        if (f.size > MAX_MB * 1048576) { setErr(t('{name} is larger than {n} MB', { name: f.name, n: MAX_MB })); continue }
        const cat = category !== 'other' ? category : isImage(f.type) ? 'photo' : /pdf/.test(f.type) ? 'document' : 'other'
        await api.post('/attachments', { petId, refType: refType || null, refId: refId || null, category: cat, filename: f.name, dataUrl: await readAsDataUrl(f) })
      }
      files.reload()
    } catch (e) { setErr(e.message) } finally { setBusy(false); if (input.current) input.current.value = '' }
  }

  const rows = files.data || []
  return (
    <Card className="p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5 sm:py-3.5">
        <span className="inline-flex items-center gap-2 text-section font-semibold text-ink-900"><Paperclip size={17} className="text-action-ink" aria-hidden />{t(title)}</span>
        <span className="flex items-center gap-2">
          <Select aria-label={t('Category')} value={category} onChange={(e) => setCategory(e.target.value)} className="h-8! w-auto! min-w-[7rem] text-sm">
            <option value="other">{t('Auto category')}</option>
            {CATEGORIES.filter(([k]) => k !== 'other').map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}
          </Select>
          <Button size="sm" variant="ghost" icon={Upload} disabled={busy} onClick={() => input.current?.click()}>{busy ? t('Uploading…') : t('Upload')}</Button>
        </span>
        <input ref={input} type="file" multiple hidden accept="image/*,application/pdf,.dcm,.txt" onChange={(e) => upload(e.target.files)} />
      </div>
      {err && <Notice tone="error" className="m-3">{err}</Notice>}
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files) }}
        className={`p-3 transition-colors ${drag ? 'bg-action-soft' : ''}`}>
        {files.loading ? <Spinner /> : rows.length === 0 ? (
          <button type="button" onClick={() => input.current?.click()}
            className={`flex w-full flex-col items-center gap-1 rounded-control border border-dashed border-line-strong px-4 ${compact ? 'py-4' : 'py-7'} text-center text-sm text-ink-450 hover:bg-hover`}>
            <Upload size={18} aria-hidden />{t('Drop X-rays, scans, lab PDFs or photos here, or click to choose')}
          </button>
        ) : (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {rows.map((a) => <Tile key={a.id} a={a} onOpen={() => setViewing(a)} />)}
          </ul>
        )}
      </div>
      {viewing && <Viewer a={viewing} onClose={() => setViewing(null)} onChanged={() => { setViewing(null); files.reload() }} />}
    </Card>
  )
}

function Tile({ a, onOpen }) {
  const { t } = usePrefs()
  const img = isImage(a.mime)
  const url = useBlobUrl(a.id, img)
  const cat = CATEGORIES.find(([k]) => k === a.category)?.[1] || 'Other'
  return (
    <li>
      <button type="button" onClick={onOpen} className="group flex w-full flex-col overflow-hidden rounded-control border border-line text-start hover:border-line-strong">
        <span className="flex aspect-[4/3] w-full items-center justify-center bg-sunken">
          {img && url ? <img src={url} alt="" className="h-full w-full object-cover" />
            : img ? <ImageIcon size={24} className="text-ink-300" aria-hidden /> : <FileText size={26} className="text-ink-300" aria-hidden />}
        </span>
        <span className="block px-2 py-1.5">
          <span className="block truncate text-sm font-medium text-ink-900">{a.title || a.filename}</span>
          <span className="block truncate text-micro text-ink-450">{t(cat)} · <DateText value={a.createdAtIso} /></span>
        </span>
      </button>
    </li>
  )
}

function Viewer({ a, onClose, onChanged }) {
  const { t } = usePrefs()
  const url = useBlobUrl(a.id)
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(a.title || '')
  const [category, setCategory] = useState(a.category || 'other')
  const pdf = /pdf/.test(a.mime || '')

  async function saveMeta() { await api.put(`/attachments/${a.id}`, { title, category }); onChanged() }
  async function remove() { if (window.confirm(t('Delete this file permanently?'))) { await api.del(`/attachments/${a.id}`); onChanged() } }

  return (
    <Modal open onClose={onClose} size="lg" title={a.title || a.filename}
      footer={<>
        <Button variant="ghost" icon={Trash2} className="me-auto text-sev-severe" onClick={remove}>Delete</Button>
        <Button variant="ghost" icon={Pencil} onClick={() => setEditing((v) => !v)}>Rename</Button>
        {url && <Button as="a" href={url} download={a.filename} variant="secondary" icon={Download}>Download</Button>}
      </>}>
      {editing && (
        <div className="mb-3 grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end">
          <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          <Field label="Category">
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}
            </Select>
          </Field>
          <Button onClick={saveMeta}>Save</Button>
        </div>
      )}
      <div className="flex min-h-[240px] items-center justify-center rounded-control bg-black/80">
        {!url ? <Spinner /> : isImage(a.mime) ? <img src={url} alt={a.title || a.filename} className="max-h-[65vh] w-auto max-w-full object-contain" />
          : pdf ? <iframe src={url} title={a.filename} className="h-[65vh] w-full rounded-control bg-white" />
            : <div className="p-8 text-center text-sm text-white/80">{t('No preview for this file type.')}<br />{a.filename}</div>}
      </div>
      <div className="mt-2 text-caption text-ink-450">{a.filename} · {sizeText(a.sizeBytes || 0)}{a.uploadedBy ? ` · ${a.uploadedBy}` : ''} · <DateText value={a.createdAtIso} /></div>
    </Modal>
  )
}
