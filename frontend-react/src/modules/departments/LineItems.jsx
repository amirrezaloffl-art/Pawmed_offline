import { useMemo } from 'react'
import { X } from 'lucide-react'
import { Select, StepButton } from '../../components/Field.jsx'
import { usePrefs } from '../../lib/prefs.jsx'
import { fmtToman } from '../../lib/format.js'

/**
 * Controlled services/consumables editor.
 * catalog: [{ id, name, price, category? }]   value: [{ refId, name, qty, unitPrice, type }]
 */
export function LineItems({ label, source, catalog = [], value = [], onChange }) {
  const { t } = usePrefs()
  const total = useMemo(() => value.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0), 0), [value])

  function add(id) {
    const c = catalog.find((x) => String(x.id) === String(id))
    if (!c) return
    onChange([...value, { refId: c.id, name: c.name, qty: 1, unitPrice: c.price, type: source === 'services' ? 'service' : 'consumable' }])
  }
  const setQty = (i, q) => onChange(value.map((l, idx) => idx === i ? { ...l, qty: Math.max(1, Number(q) || 1) } : l))
  const remove = (i) => onChange(value.filter((_, idx) => idx !== i))

  const options = useMemo(() => {
    if (source !== 'services') return catalog.map((c) => ({ ...c }))
    const byCat = {}
    catalog.forEach((c) => { (byCat[c.category || 'Other'] = byCat[c.category || 'Other'] || []).push(c) })
    return byCat
  }, [catalog, source])

  return (
    <div data-tour="dept-billing">
      <div className="mb-2 text-caption font-medium uppercase tracking-wide text-ink-450">{t(label)}</div>
      <div className="mb-2 max-w-md">
        <Select value="" onChange={(e) => { if (e.target.value) add(e.target.value) }}>
          <option value="">{source === 'services' ? t('+ Add service…') : t('+ Add consumable…')}</option>
          {source === 'services'
            ? Object.keys(options).sort().map((cat) => (
                <optgroup key={cat} label={cat}>
                  {options[cat].map((c) => <option key={c.id} value={c.id}>{c.name} · {fmtToman(c.price)}</option>)}
                </optgroup>
              ))
            : catalog.map((c) => <option key={c.id} value={c.id}>{c.name} · {fmtToman(c.price)}</option>)}
        </Select>
      </div>

      {value.length === 0 ? (
        <div className="rounded-control border border-line bg-sunken px-3 py-2 text-caption text-ink-450">{t('Nothing added.')}</div>
      ) : (
        <div className="overflow-hidden rounded-control border border-line">
          {value.map((l, i) => (
            <div key={i} className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-line px-3 py-2 last:border-b-0 sm:flex-nowrap sm:py-1.5">
              <span className="min-w-0 basis-full truncate text-sm text-ink-900 sm:basis-0 sm:flex-1">{l.name}</span>
              <span className="flex items-center gap-1">
                <StepButton kind="minus" size="sm" onClick={() => setQty(i, (Number(l.qty) || 1) - 1)} disabled={(Number(l.qty) || 1) <= 1} label={t('Decrease')} />
                <input type="number" min="1" inputMode="numeric" aria-label={t('Quantity')} value={l.qty} onChange={(e) => setQty(i, e.target.value)}
                  className="h-8 w-12 rounded-control border border-line-strong bg-sunken px-1 text-center text-sm text-ink-900 tnum outline-none focus:border-action" />
                <StepButton kind="plus" size="sm" onClick={() => setQty(i, (Number(l.qty) || 1) + 1)} label={t('Increase')} />
              </span>
              <span className="text-caption text-ink-450 tnum sm:w-28 sm:text-end sm:text-sm">{fmtToman(l.unitPrice)}</span>
              <span className="ms-auto text-end text-sm font-medium text-ink-900 tnum sm:ms-0 sm:w-28">{fmtToman((l.qty || 0) * (l.unitPrice || 0))}</span>
              <button type="button" onClick={() => remove(i)} aria-label={t('Remove')} className="rounded-full p-1.5 text-ink-450 hover:bg-hover hover:text-sev-severe"><X size={15} /></button>
            </div>
          ))}
          <div className="flex items-center justify-between bg-sunken px-3 py-2">
            <span className="text-caption font-medium uppercase tracking-wide text-ink-450">{t('Total')}</span>
            <span className="text-card font-semibold text-ink-900 tnum">{fmtToman(total)}</span>
          </div>
        </div>
      )}
    </div>
  )
}
