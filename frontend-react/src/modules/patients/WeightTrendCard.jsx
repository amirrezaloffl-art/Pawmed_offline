import { useMemo } from 'react'
import { TrendingUp } from 'lucide-react'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { Card } from '../../components/Card.jsx'
import { weightText } from '../../lib/format.js'

const isIso = (s) => /^\d{4}-\d{2}-\d{2}/.test(s || '')
const parseKg = (v) => { const n = parseFloat(String(v ?? '').replace(/[^\d.]/g, '')); return Number.isFinite(n) && n > 0 ? n : null }

/** Weight over time, gathered from dept records + lab results (which capture a weight field). */
export function WeightTrendCard({ petId, currentWeightKg }) {
  const { t, fmt } = usePrefs()
  const dept = useApi(`/dept-records?pet_id=${encodeURIComponent(petId)}`)
  const lab = useApi(`/lab-results?pet_id=${encodeURIComponent(petId)}`)

  const points = useMemo(() => {
    const raw = []
    const add = (dateIso, w) => { const kg = parseKg(w); if (kg && isIso(dateIso)) raw.push({ date: dateIso.slice(0, 10), kg }) }
    ;(dept.data || []).forEach((r) => add(r.recordDateIso, r.data?.weight))
    ;(lab.data || []).forEach((r) => add(r.resultDateIso, r.data?.weight))
    // one reading per day (latest wins), sorted ascending
    const byDay = {}
    raw.forEach((p) => { byDay[p.date] = p })
    return Object.values(byDay).sort((a, b) => a.date.localeCompare(b.date))
  }, [dept.data, lab.data])

  const loading = dept.loading || lab.loading
  const latest = points.length ? points[points.length - 1].kg : parseKg(currentWeightKg)

  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center justify-between">
        <span className="inline-flex items-center gap-2 text-section font-semibold text-ink-900"><TrendingUp size={17} className="text-action-ink" />{t('Weight trend')}</span>
        {latest != null && <span className="text-card font-semibold text-ink-900 tnum">{weightText(latest)}</span>}
      </div>
      {loading ? (
        <div className="h-[150px] animate-pulse rounded-control bg-sunken" />
      ) : points.length < 2 ? (
        <p className="py-6 text-center text-caption text-ink-450">
          {points.length === 1 || latest != null ? t('Not enough readings yet to chart a trend.') : t('No weight readings recorded yet.')}
        </p>
      ) : (
        <Chart points={points} fmt={fmt} />
      )}
    </Card>
  )
}

function Chart({ points, fmt }) {
  const W = 640, H = 150, padX = 10, padTop = 14, padBottom = 22
  const kgs = points.map((p) => p.kg)
  let min = Math.min(...kgs), max = Math.max(...kgs)
  if (min === max) { min -= 1; max += 1 }
  const pad = (max - min) * 0.15
  min -= pad; max += pad
  const x = (i) => padX + (i * (W - padX * 2)) / (points.length - 1)
  const y = (kg) => padTop + (1 - (kg - min) / (max - min)) * (H - padTop - padBottom)
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.kg).toFixed(1)}`).join(' ')
  const area = `${line} L${x(points.length - 1).toFixed(1)},${(H - padBottom).toFixed(1)} L${padX},${(H - padBottom).toFixed(1)} Z`
  const lastIdx = points.length - 1

  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" preserveAspectRatio="none" style={{ display: 'block', minHeight: 150 }} role="img" aria-label="Weight trend chart">
        <defs>
          <linearGradient id="wt-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--action)" stopOpacity="0.18" />
            <stop offset="100%" stopColor="var(--action)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#wt-fill)" />
        <path d={line} fill="none" stroke="var(--action)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={x(i)} cy={y(p.kg)} r={i === lastIdx ? 4 : 2.5} fill="var(--action)" />
            {(i === 0 || i === lastIdx) && (
              <text x={Math.min(Math.max(x(i), 16), W - 16)} y={H - 7} textAnchor={i === 0 ? 'start' : 'end'} fontSize="10" fill="var(--ink-450)">{fmt(p.date, { mode: 'short' })}</text>
            )}
            {i === lastIdx && <text x={x(i)} y={y(p.kg) - 8} textAnchor="end" fontSize="10.5" fontWeight="600" fill="var(--ink-900)">{p.kg}</text>}
          </g>
        ))}
      </svg>
    </div>
  )
}
