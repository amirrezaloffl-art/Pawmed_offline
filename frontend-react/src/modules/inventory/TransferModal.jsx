import { useMemo, useState } from 'react'
import { ArrowLeftRight, Plus, Trash2 } from 'lucide-react'
import { api } from '../../lib/api.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { useBranches } from '../../lib/branch.jsx'
import { Modal } from '../../components/Modal.jsx'
import { Button } from '../../components/Button.jsx'
import { Field, Input, Select, Textarea } from '../../components/Field.jsx'
import { Notice } from '../../components/Feedback.jsx'

const qtyAt = (item, branchId) => (item?.byBranch || []).find((b) => String(b.branchId) === String(branchId))?.quantity || 0

/** Move stock between two branches. Only used when the clinic has 2+ active branches. */
export function TransferModal({ open, items, initialItemId, onClose, onSaved }) {
  const { t, digits } = usePrefs()
  const { active, current } = useBranches()
  const [from, setFrom] = useState(() => String(current || active[0]?.id || ''))
  const [to, setTo] = useState(() => String(active.find((b) => String(b.id) !== String(current || active[0]?.id))?.id || ''))
  const [lines, setLines] = useState(() => [{ itemId: initialItemId ? String(initialItemId) : '', qty: '1' }])
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const itemById = useMemo(() => Object.fromEntries(items.map((i) => [String(i.id), i])), [items])
  const setLine = (i, k, v) => setLines((x) => x.map((y, j) => (j === i ? { ...y, [k]: v } : y)))

  // Picking a "from" branch that equals "to" moves "to" onto another branch.
  function changeFrom(v) {
    setFrom(v)
    if (v === to) setTo(String(active.find((b) => String(b.id) !== v)?.id || ''))
  }

  const rowState = lines.map((l) => {
    const avail = qtyAt(itemById[l.itemId], from)
    const qty = parseInt(l.qty, 10) || 0
    return { avail, qty, ok: !!l.itemId && qty > 0 && qty <= avail }
  })
  const valid = !!from && !!to && from !== to && lines.length > 0 && rowState.every((r) => r.ok)

  async function save() {
    setBusy(true); setErr('')
    try {
      await api.post('/stock-transfers', {
        fromBranchId: Number(from), toBranchId: Number(to), note: note.trim() || null,
        lines: lines.map((l) => ({ itemId: Number(l.itemId), qty: parseInt(l.qty, 10) })),
      })
      onSaved?.()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  return (
    <Modal open={open} onClose={onClose} title="Transfer stock" size="lg"
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button icon={ArrowLeftRight} onClick={save} disabled={busy || !valid}>{busy ? 'Saving…' : 'Transfer'}</Button>
      </>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="From branch">
          <Select value={from} onChange={(e) => changeFrom(e.target.value)}>
            {active.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        </Field>
        <Field label="To branch">
          <Select value={to} onChange={(e) => setTo(e.target.value)}>
            {active.filter((b) => String(b.id) !== from).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        </Field>
      </div>

      <div className="mt-4 rounded-control border border-line">
        {lines.map((l, i) => (
          <div key={i} className="grid grid-cols-[1fr_36px] items-center gap-2 border-t border-line px-3 py-2 first:border-t-0 sm:grid-cols-[1fr_150px_36px]">
            <Select value={l.itemId} aria-label={t('Item')} onChange={(e) => setLine(i, 'itemId', e.target.value)}>
              <option value="">{t('— Select item —')}</option>
              {items.map((it) => <option key={it.id} value={it.id}>{`${it.name} (${digits(qtyAt(it, from))})`}</option>)}
            </Select>
            <button type="button" aria-label={t('Remove')} disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, j) => j !== i))}
              className="justify-self-center rounded-full p-1.5 text-ink-450 hover:bg-hover hover:text-sev-severe disabled:opacity-40 sm:order-last"><Trash2 size={14} /></button>
            <div className="col-span-2 flex items-center gap-2 sm:col-span-1">
              <Input numeric noStepper min={1} max={rowState[i].avail} aria-label={t('Qty')} value={l.qty} className="h-8 text-end" onChange={(e) => setLine(i, 'qty', e.target.value)} />
              {l.itemId && <span className={`whitespace-nowrap text-caption tnum ${rowState[i].qty > rowState[i].avail ? 'text-sev-severe' : 'text-ink-450'}`}>{t('of {n} available', { n: digits(rowState[i].avail) })}</span>}
            </div>
          </div>
        ))}
        <div className="border-t border-line px-3 py-2">
          <Button size="sm" variant="ghost" icon={Plus} onClick={() => setLines([...lines, { itemId: '', qty: '1' }])}>Add item</Button>
        </div>
      </div>
      <Field label="Notes" className="mt-3"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} dir="auto" /></Field>
      {err && <Notice tone="error" className="mt-3">{err}</Notice>}
    </Modal>
  )
}

/** Per-branch quantity list for one item, with a shortcut to transfer it. Renders nothing for single-branch clinics. */
export function BranchStock({ item, onTransfer }) {
  const { t, digits } = usePrefs()
  const { multi, active, current, name } = useBranches()
  if (!multi || !item) return null
  return (
    <div className="rounded-control border border-line">
      <div className="flex items-center justify-between border-b border-line px-3 py-2">
        <span className="text-caption font-medium uppercase tracking-wide text-ink-450">{t('Stock by branch')}</span>
        <Button size="sm" variant="ghost" icon={ArrowLeftRight} onClick={onTransfer}>Transfer</Button>
      </div>
      <ul>
        {active.map((b) => {
          const mine = String(b.id) === String(current)
          return (
            <li key={b.id} className={`flex items-center justify-between border-b border-line px-3 py-1.5 text-sm ${mine ? 'bg-sunken' : ''}`}>
              <span className={mine ? 'font-medium text-ink-900' : 'text-ink-600'}>{name(b.id)}{mine && <span className="ms-1.5 text-micro text-ink-450">{t('This branch')}</span>}</span>
              <span className="tnum text-ink-900">{digits(qtyAt(item, b.id))}</span>
            </li>
          )
        })}
        <li className="flex items-center justify-between px-3 py-1.5 text-sm text-ink-450">
          <span>{t('Total')}</span><b className="tnum">{digits(item.totalQuantity ?? item.quantity ?? 0)}</b>
        </li>
      </ul>
    </div>
  )
}
