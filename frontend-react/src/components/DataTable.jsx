import { useMemo, useState } from 'react'
import { ArrowDownWideNarrow, ArrowUpNarrowWide, ChevronDown, ChevronRight, ChevronLeft, ChevronUp } from 'lucide-react'
import { usePrefs } from '../lib/prefs.jsx'
import { useIsPhone } from '../lib/useMediaQuery.js'
import { Select } from './Field.jsx'

/**
 * Sortable data table. Whole row is the click target.
 * columns: [{ key, label, unit, align, width, primary, render(row), sortValue(row), sortable, mobile }]
 *
 * On phones the table becomes a list of cards: an unlabeled column (thumbnail)
 * leads, the primary column is the title, the first right-aligned column is the
 * headline figure, and the rest show as labelled details. `mobile: false` hides
 * a column there.
 */
export function DataTable({
  columns, rows, onRowClick, rowKey = (r) => r.id, empty, initialSort, dense = false,
  rowLabel = (r) => r.name, className = '', dim = false,
}) {
  const { t } = usePrefs()
  const phone = useIsPhone()
  const [sort, setSort] = useState(initialSort || null)

  const sorted = useMemo(() => {
    if (!sort) return rows
    const col = columns.find((c) => c.key === sort.key)
    if (!col) return rows
    const get = col.sortValue || ((r) => r[col.key])
    return [...rows].sort((a, b) => {
      const va = get(a); const vb = get(b)
      if (va == null && vb == null) return 0
      if (va == null) return 1
      if (vb == null) return -1
      const r = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb))
      return sort.dir === 'asc' ? r : -r
    })
  }, [rows, sort, columns])

  if (!rows?.length && empty) return empty

  const toggle = (col) => {
    if (col.sortable === false) return
    setSort((s) => (s?.key === col.key ? { key: col.key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: col.key, dir: 'asc' }))
  }

  if (phone) {
    return <CardList {...{ columns, rows: sorted, onRowClick, rowKey, rowLabel, className, dim, sort, setSort }} />
  }

  return (
    <div className={`overflow-x-auto transition-opacity duration-200 ${dim ? 'opacity-60' : ''} ${className}`}>
      <table className="w-full border-separate border-spacing-0 text-base">
        <thead>
          <tr>
            {columns.map((c, i) => {
              const active = sort?.key === c.key
              const right = c.align === 'right'
              return (
                <th key={c.key} scope="col" style={{ width: c.width }}
                  aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  className={[
                    'h-9 bg-sunken px-3 text-caption font-medium whitespace-nowrap border-b border-line',
                    right ? 'text-end' : 'text-start',
                    i === 0 ? 'rounded-s-control' : '', i === columns.length - 1 ? 'rounded-e-control' : '',
                    active ? 'text-ink-900' : 'text-ink-450',
                  ].join(' ')}>
                  {c.sortable === false || !c.label ? (
                    <span>{t(c.label)}{c.unit && <span className="text-ink-300"> ({t(c.unit)})</span>}</span>
                  ) : (
                    <button type="button" onClick={() => toggle(c)}
                      className={`inline-flex items-center gap-1 hover:text-ink-900 ${right ? 'flex-row-reverse' : ''}`}>
                      <span>{t(c.label)}{c.unit && <span className="text-ink-300"> ({t(c.unit)})</span>}</span>
                      {active && (sort.dir === 'asc' ? <ChevronUp size={13} /> : <ChevronDown size={13} />)}
                    </button>
                  )}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={rowKey(r)}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
              onKeyDown={onRowClick ? (e) => { if (e.key === 'Enter') onRowClick(r) } : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              aria-label={onRowClick ? `${t('Open')} ${rowLabel(r) ?? ''}` : undefined}
              className={onRowClick ? 'cursor-pointer transition-colors duration-100 hover:bg-hover focus-visible:bg-hover' : ''}>
              {columns.map((c) => (
                <td key={c.key}
                  className={[
                    dense ? 'h-9' : 'h-10', 'px-3 border-b border-line text-ink-600',
                    c.align === 'right' ? 'text-end tnum' : '',
                    c.primary ? 'font-medium text-ink-900' : '',
                  ].join(' ')}>
                  {c.render ? c.render(r) : (r[c.key] ?? '—')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function CardList({ columns, rows, onRowClick, rowKey, rowLabel, className, dim, sort, setSort }) {
  const { t, dir } = usePrefs()
  const cols = columns.filter((c) => c.mobile !== false)
  const lead = cols.find((c) => !c.label && !c.primary)
  const title = cols.find((c) => c.primary) || cols.find((c) => c !== lead)
  const figure = cols.find((c) => c.align === 'right' && c !== title)
  const details = cols.filter((c) => c !== lead && c !== title && c !== figure)
  const sortable = columns.filter((c) => c.sortable !== false && c.label)
  const Chevron = dir === 'rtl' ? ChevronLeft : ChevronRight
  const cell = (c, r) => (c.render ? c.render(r) : (r[c.key] ?? '—'))

  return (
    <div className={`transition-opacity duration-200 ${dim ? 'opacity-60' : ''} ${className}`}>
      {sortable.length > 1 && (
        <div className="flex items-center gap-2 px-1 pb-2">
          <span className="text-caption text-ink-450">{t('Sort by')}</span>
          <Select aria-label={t('Sort by')} className="h-8! w-auto! min-w-[8rem] text-sm"
            value={sort?.key || ''} onChange={(e) => setSort({ key: e.target.value, dir: sort?.dir || 'asc' })}>
            {!sort && <option value="">{t('Default')}</option>}
            {sortable.map((c) => <option key={c.key} value={c.key}>{t(c.label)}</option>)}
          </Select>
          {sort && (
            <button type="button" onClick={() => setSort({ ...sort, dir: sort.dir === 'asc' ? 'desc' : 'asc' })}
              aria-label={sort.dir === 'asc' ? t('Ascending') : t('Descending')} title={sort.dir === 'asc' ? t('Ascending') : t('Descending')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line-strong text-ink-600 hover:bg-hover">
              {sort.dir === 'asc' ? <ArrowUpNarrowWide size={15} /> : <ArrowDownWideNarrow size={15} />}
            </button>
          )}
        </div>
      )}
      <ul className="flex flex-col gap-1.5">
        {rows.map((r) => {
          // Skip empty details ("—") — on a small card they are just noise.
          const shown = details.filter((c) => { const v = cell(c, r); return v != null && v !== '' && v !== '—' })
          const body = (
            <>
              {lead && <div className="shrink-0">{cell(lead, r)}</div>}
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 text-base font-medium text-ink-900 [overflow-wrap:anywhere]">{cell(title, r)}</div>
                  {figure && (
                    <div className="shrink-0 text-end text-base font-medium text-ink-900 tnum">
                      {cell(figure, r)}
                    </div>
                  )}
                </div>
                {shown.length > 0 && (
                  <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1">
                    {shown.map((c) => (
                      <div key={c.key} className="min-w-0">
                        {c.label && <dt className="text-micro text-ink-300">{t(c.label)}</dt>}
                        <dd className="min-w-0 overflow-hidden truncate text-sm text-ink-600 [&_*]:max-w-full [&_*]:truncate">{cell(c, r)}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
              {onRowClick && <Chevron size={16} className="mt-1 shrink-0 text-ink-300" aria-hidden />}
            </>
          )
          return (
            <li key={rowKey(r)}>
              {onRowClick ? (
                <button type="button" onClick={() => onRowClick(r)} aria-label={`${t('Open')} ${rowLabel(r) ?? ''}`}
                  className="inset-row flex w-full items-start gap-3 p-3 text-start transition-colors duration-100 hover:bg-hover active:bg-hover">
                  {body}
                </button>
              ) : (
                <div className="inset-row flex items-start gap-3 p-3">{body}</div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
