import { useState } from 'react'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { fmtToman } from '../../lib/format.js'
import { SegmentedControl } from '../../components/Field.jsx'
import { Spinner } from '../../components/Feedback.jsx'
import { BranchTag } from '../../lib/branch.jsx'
import { DateText } from '../../components/DateText.jsx'

const REASON = { receive: 'Received', invoice: 'Sold / used', 'invoice-edit': 'Invoice edited', void: 'Invoice voided', restore: 'Invoice restored', stocktake: 'Stock-take', adjust: 'Manual adjustment', transfer: 'Branch transfer' }

/** Batches received and the full movement trail for one inventory item. */
export function StockHistory({ itemId }) {
  const { t, digits } = usePrefs()
  const [tab, setTab] = useState('moves')
  const moves = useApi(tab === 'moves' ? `/inventory/items/${itemId}/movements` : null)
  const lots = useApi(tab === 'lots' ? `/inventory/items/${itemId}/lots` : null)
  const today = new Date().toISOString().slice(0, 10)
  return (
    <div className="rounded-control border border-line">
      <div className="flex items-center justify-between border-b border-line px-3 py-2">
        <span className="text-caption font-medium uppercase tracking-wide text-ink-450">{t('Stock history')}</span>
        <SegmentedControl size="sm" value={tab} onChange={setTab} label="Stock history" items={[{ value: 'moves', label: 'Movements' }, { value: 'lots', label: 'Batches' }]} />
      </div>
      <div className="max-h-56 overflow-y-auto">
        {tab === 'moves' ? (moves.loading ? <Spinner /> : !(moves.data || []).length ? <div className="px-3 py-3 text-caption text-ink-450">{t('No movements yet.')}</div> : (
          <ul>{moves.data.map((m) => (
            <li key={m.id} className="flex items-center gap-3 border-b border-line px-3 py-1.5 text-sm last:border-b-0">
              <span className="w-24 shrink-0 text-caption text-ink-450"><DateText value={m.atIso} /></span>
              <span className="min-w-0 flex-1 truncate text-ink-600">{t(REASON[m.reason] || m.reason)}{m.note ? ` · ${m.note}` : ''}{m.by ? ` · ${m.by}` : ''}<BranchTag id={m.branchId} /></span>
              <span className={`font-medium tnum ${m.delta < 0 ? 'text-sev-moderate' : 'text-sev-normal'}`}>{m.delta > 0 ? '+' : ''}{digits(m.delta)}</span>
            </li>
          ))}</ul>
        )) : (lots.loading ? <Spinner /> : !(lots.data || []).length ? <div className="px-3 py-3 text-caption text-ink-450">{t('No batches received yet.')}</div> : (
          <ul>{lots.data.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-x-3 border-b border-line px-3 py-1.5 text-sm last:border-b-0">
              <span className="w-24 text-caption text-ink-450"><DateText value={l.receivedAtIso} /></span>
              <span className="min-w-0 flex-1 text-ink-900" dir="ltr">{l.batchNumber || '—'}</span>
              <span className={`text-caption ${l.expiryIso && l.expiryIso < today ? 'text-sev-severe' : 'text-ink-450'}`}>{l.expiryIso ? <>{t('Exp.')} <DateText value={l.expiryIso} /></> : ''}</span>
              <span className="tnum text-ink-900">+{digits(l.quantity)}</span>
              <span className="tnum text-caption text-ink-450">{fmtToman(l.unitCost)}</span>
            </li>
          ))}</ul>
        ))}
      </div>
    </div>
  )
}
