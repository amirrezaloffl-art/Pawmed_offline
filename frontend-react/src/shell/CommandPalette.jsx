import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, CornerDownLeft, CalendarPlus, Receipt, BedDouble, Stethoscope, PawPrint, UserRound, FileText, Plus, Wallet, Loader2 } from 'lucide-react'
import { NAV } from './nav.js'
import { api } from '../lib/api.js'
import { usePrefs } from '../lib/prefs.jsx'
import { useCurrentUser } from '../lib/user.jsx'
import { SPECIES_EMOJI, fmtToman } from '../lib/format.js'

const QUICK = [
  { label: 'New appointment', to: '/appointments?new=1', Icon: CalendarPlus, hint: 'N A' },
  { label: 'New invoice', to: '/billing?new=1', Icon: Receipt, hint: 'N I' },
  { label: 'New patient', to: '/patients?new=1', Icon: Plus, hint: 'N P' },
  { label: 'Admit patient', to: '/hospital?admit=', Icon: BedDouble },
  { label: 'Cash desk', to: '/cash-desk', Icon: Wallet, hint: 'G C' },
]

// Ctrl/Cmd+K or "/" — find a patient, owner (name, phone, file #), invoice or page, and act on it.
export function CommandPalette({ open, onClose }) {
  const nav = useNavigate()
  const { t, digits, phone } = usePrefs()
  const { isAdmin } = useCurrentUser()
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const [found, setFound] = useState(null)
  const [loading, setLoading] = useState(false)
  const inputRef = useRef(null)
  const seq = useRef(0)

  const pages = useMemo(() => NAV.flatMap((g) => g.items)
    .filter((it) => !it.adminOnly || isAdmin)
    .map((it) => ({ kind: 'page', label: t(it.label), hint: t(it.group), to: it.to, Icon: it.icon })), [isAdmin, t])

  // Debounced server search for records.
  useEffect(() => {
    const s = q.trim()
    if (!s) { setFound(null); setLoading(false); return undefined }
    const id = ++seq.current
    setLoading(true)
    const h = setTimeout(() => {
      api.get(`/search?q=${encodeURIComponent(s)}`)
        .then((r) => { if (id === seq.current) setFound(r) })
        .catch(() => { if (id === seq.current) setFound({ pets: [], owners: [], invoices: [] }) })
        .finally(() => { if (id === seq.current) setLoading(false) })
    }, 160)
    return () => clearTimeout(h)
  }, [q])

  const results = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return [...QUICK.map((c) => ({ ...c, kind: 'quick', label: t(c.label) })), ...pages]
    const out = []
    const pets = found?.pets || []
    pets.forEach((p, i) => {
      out.push({ kind: 'pet', label: p.name, emoji: SPECIES_EMOJI[p.species] || '🐾', hint: [p.ownerName, phone(p.ownerPhone)].filter(Boolean).join(' · '), to: `/patients/${p.id}` })
      // The best match gets one-key actions right under it.
      if (i === 0) {
        out.push({ kind: 'action', label: t('Book appointment for {name}', { name: p.name }), Icon: CalendarPlus, to: `/appointments?new=1&petId=${p.id}` })
        out.push({ kind: 'action', label: t('New invoice for {name}', { name: p.name }), Icon: Receipt, to: `/billing?new=1&petId=${p.id}` })
        out.push({ kind: 'action', label: t('Internal medicine visit for {name}', { name: p.name }), Icon: Stethoscope, to: `/departments/internal?petId=${p.id}` })
        out.push({ kind: 'action', label: t('Admit {name}', { name: p.name }), Icon: BedDouble, to: `/hospital?admit=${p.id}` })
      }
    })
    for (const o of found?.owners || []) {
      if (o.petIds.length === 1 && pets.some((p) => p.id === o.petIds[0])) continue // already listed via their pet
      out.push({ kind: 'owner', label: o.name, Icon: UserRound, hint: [phone(o.phone), o.fileNumber && `#${o.fileNumber}`].filter(Boolean).join(' · '),
        to: o.petIds.length === 1 ? `/patients/${o.petIds[0]}` : `/patients?q=${encodeURIComponent(o.name)}` })
    }
    for (const i of found?.invoices || []) {
      out.push({ kind: 'invoice', label: i.invoiceNumber, Icon: FileText, hint: `${fmtToman(i.grandTotal)}${i.balance > 0 ? ` · ${t('Balance')} ${fmtToman(i.balance)}` : ''}`, to: `/billing?open=${i.id}` })
    }
    out.push(...pages.filter((c) => (c.label + ' ' + c.hint).toLowerCase().includes(s)))
    return out
  }, [q, found, pages, t, phone])

  useEffect(() => { if (open) { setQ(''); setActive(0); setFound(null); setTimeout(() => inputRef.current?.focus(), 0) } }, [open])
  useEffect(() => { setActive(0) }, [results.length, q])

  if (!open) return null

  function go(cmd) { if (!cmd) return; onClose(); nav(cmd.to) }
  function onKey(e) {
    if (e.key === 'Escape') { onClose() }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); go(results[active]) }
  }

  const heading = { quick: 'Quick actions', page: 'Pages', pet: 'Patients', owner: 'Owners', invoice: 'Invoices' }
  let last = null
  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center px-3 pt-[8vh] sm:px-4 sm:pt-[12vh]" role="dialog" aria-modal="true" aria-label={t('Search')}>
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="glass-float anim-modal relative w-full max-w-xl overflow-hidden rounded-panel">
        <div className="flex items-center gap-2.5 border-b border-line px-4">
          {loading ? <Loader2 size={17} className="spin text-ink-450" aria-hidden /> : <Search size={17} className="text-ink-450" aria-hidden />}
          <input
            ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey}
            placeholder={t('Patient, owner, phone, file # or invoice…')} aria-label={t('Search')}
            role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={`pal-${active}`}
            className="h-12 min-w-0 flex-1 bg-transparent text-base text-ink-900 outline-none placeholder:text-ink-300"
          />
          <kbd className="hidden rounded border border-line-strong px-1.5 py-0.5 text-micro text-ink-450 sm:inline">Esc</kbd>
        </div>
        <ul id="palette-list" className="max-h-[60vh] overflow-y-auto p-2" role="listbox">
          {results.length === 0 && !loading && <li className="px-3 py-6 text-center text-sm text-ink-450">{t('No matches.')}</li>}
          {results.map((c, i) => {
            const group = c.kind === 'action' ? 'pet' : c.kind
            const head = group !== last && heading[group]
            last = group
            const Icon = c.Icon
            return (
              <li key={`${c.kind}-${c.to}-${i}`}>
                {head && <div className="px-3 pb-1 pt-2 text-micro font-medium uppercase tracking-wide text-ink-300">{t(head)}</div>}
                <button
                  id={`pal-${i}`} role="option" aria-selected={i === active}
                  type="button" onClick={() => go(c)} onMouseEnter={() => setActive(i)}
                  className={`flex w-full items-center gap-3 rounded-control py-2.5 text-start transition-colors ${c.kind === 'action' ? 'ps-9 pe-3' : 'px-3'} ${i === active ? 'bg-action-soft text-action-ink' : 'text-ink-600 hover:bg-hover'}`}
                >
                  {c.emoji ? <span className="w-[17px] text-center" aria-hidden>{c.emoji}</span> : Icon ? <Icon size={c.kind === 'action' ? 15 : 17} aria-hidden /> : <PawPrint size={17} aria-hidden />}
                  <span className={`min-w-0 flex-1 truncate ${c.kind === 'action' ? 'text-sm' : 'text-base'} text-ink-900`}>{c.label}</span>
                  {c.hint && <span className="hidden max-w-[45%] truncate text-caption text-ink-450 sm:inline" dir="auto">{digits(c.hint)}</span>}
                  {i === active && <CornerDownLeft size={14} className="shrink-0 text-ink-300" aria-hidden />}
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

export function ShortcutsOverlay({ open, onClose }) {
  const { t } = usePrefs()
  if (!open) return null
  const rows = [
    ['Ctrl K  /  /', 'Search patients, owners, invoices'],
    ['N  A', 'New appointment'], ['N  I', 'New invoice'], ['N  P', 'New patient'],
    ['G  D', 'Go to dashboard'], ['G  P', 'Go to patients'], ['G  A', 'Go to appointments'], ['G  B', 'Go to billing'],
    ['G  C', 'Go to cash desk'], ['G  H', 'Go to hospital'], ['G  I', 'Go to inventory'], ['G  R', 'Go to reports'],
    ['?', 'Show this help'],
    ['Esc', 'Close dialogs'],
  ]
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center px-4" role="dialog" aria-modal="true" aria-label={t('Keyboard shortcuts')}>
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="glass-float anim-modal relative max-h-[85vh] w-full max-w-sm overflow-y-auto rounded-panel p-5">
        <div className="mb-3 text-section font-semibold text-ink-900">{t('Keyboard shortcuts')}</div>
        <dl className="space-y-2">
          {rows.map(([k, d]) => (
            <div key={k} className="flex items-center justify-between gap-3">
              <dt className="text-sm text-ink-600">{t(d)}</dt>
              <dd><kbd className="whitespace-nowrap rounded border border-line-strong px-1.5 py-0.5 text-micro text-ink-450" dir="ltr">{k}</kbd></dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-caption text-ink-450">{t('Two-key shortcuts: press the first key, then the second.')}</p>
      </div>
    </div>
  )
}
