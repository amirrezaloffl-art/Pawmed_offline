import { useState } from 'react'
import { usePrefs } from '../../lib/prefs.jsx'

// Modified Triadan numbering. Quadrants: 1 upper-right, 2 upper-left, 3 lower-left, 4 lower-right.
// Adult dog: 42 teeth; adult cat: 30 (no upper 105; lower 301-303 incisors, 304 canine, 307-309).
const DOG = {
  1: [101, 102, 103, 104, 105, 106, 107, 108, 109, 110], 2: [201, 202, 203, 204, 205, 206, 207, 208, 209, 210],
  3: [301, 302, 303, 304, 305, 306, 307, 308, 309, 310, 311], 4: [401, 402, 403, 404, 405, 406, 407, 408, 409, 410, 411],
}
const CAT = {
  1: [101, 102, 103, 104, 106, 107, 108, 109], 2: [201, 202, 203, 204, 206, 207, 208, 209],
  3: [301, 302, 303, 304, 307, 308, 309], 4: [401, 402, 403, 404, 407, 408, 409],
}

export const TOOTH_STATUS = {
  missing: { label: 'Missing', color: '#9aa6b2', short: 'M' },
  extracted: { label: 'Extracted', color: '#e35d6a', short: 'X' },
  fractured: { label: 'Fractured', color: '#ef8b50', short: 'F' },
  resorption: { label: 'Resorption', color: '#c27ce0', short: 'R' },
  calculus: { label: 'Calculus', color: '#e3b44e', short: 'C' },
  mobile: { label: 'Mobile', color: '#d9a03f', short: 'Mo' },
  treated: { label: 'Treated', color: '#3b9ae1', short: 'T' },
}

export const teethFor = (species) => (species === 'cat' ? CAT : DOG)

/** value: { "108": "fractured", ... } — click a tooth to apply the chosen status, click again to clear. */
export function DentalChart({ species, value = {}, onChange }) {
  const { t, digits } = usePrefs()
  const [tool, setTool] = useState('extracted')
  const q = teethFor(species)
  const toggle = (n) => {
    const next = { ...value }
    if (next[n] === tool) delete next[n]; else next[n] = tool
    onChange(next)
  }
  const Tooth = ({ n }) => {
    const st = TOOTH_STATUS[value[n]]
    return (
      <button type="button" onClick={() => toggle(n)} aria-pressed={!!st}
        aria-label={`${t('Tooth')} ${n}${st ? ` — ${t(st.label)}` : ''}`} title={st ? `${n} · ${t(st.label)}` : String(n)}
        className="flex h-11 w-full min-w-0 flex-col items-center justify-center rounded-md border text-[10px] leading-tight tnum transition-colors hover:bg-hover"
        style={st ? { background: `${st.color}26`, borderColor: st.color, color: st.color } : { borderColor: 'var(--line-strong)', color: 'var(--ink-600)' }}>
        <span className="font-semibold">{digits(n)}</span>
        <span className="h-3">{st ? st.short : ''}</span>
      </button>
    )
  }
  // Viewer-facing arch: patient's right on screen-left (as on a dental chart).
  const Row = ({ right, left }) => (
    <div className="flex gap-2" dir="ltr">
      <div className="grid flex-1 gap-1" style={{ gridTemplateColumns: `repeat(${right.length}, minmax(0,1fr))` }}>{[...right].reverse().map((n) => <Tooth key={n} n={n} />)}</div>
      <div className="w-px shrink-0 bg-line-strong" aria-hidden />
      <div className="grid flex-1 gap-1" style={{ gridTemplateColumns: `repeat(${left.length}, minmax(0,1fr))` }}>{left.map((n) => <Tooth key={n} n={n} />)}</div>
    </div>
  )
  const counts = Object.values(value).reduce((m, s) => ({ ...m, [s]: (m[s] || 0) + 1 }), {})

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={t('Status to apply')}>
        {Object.entries(TOOTH_STATUS).map(([k, s]) => (
          <button key={k} type="button" role="radio" aria-checked={tool === k} onClick={() => setTool(k)}
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-caption font-medium transition-colors"
            style={tool === k ? { background: s.color, borderColor: s.color, color: '#fff' } : { borderColor: 'var(--line-strong)', color: 'var(--ink-600)' }}>
            <span className="h-2 w-2 rounded-full" style={{ background: tool === k ? '#fff' : s.color }} aria-hidden />
            {t(s.label)}{counts[k] ? ` · ${digits(counts[k])}` : ''}
          </button>
        ))}
      </div>
      <div className="overflow-x-auto">
        <div className="min-w-[520px] space-y-1.5 rounded-control border border-line p-2">
          <div className="flex justify-between px-1 text-micro uppercase text-ink-300" dir="ltr"><span>{t('Right')}</span><span>{t('Upper')}</span><span>{t('Left')}</span></div>
          <Row right={q[1]} left={q[2]} />
          <div className="h-px bg-line" aria-hidden />
          <Row right={q[4]} left={q[3]} />
          <div className="text-center text-micro uppercase text-ink-300">{t('Lower')}</div>
        </div>
      </div>
      <p className="mt-1.5 text-caption text-ink-450">{species === 'cat' ? t('Feline adult dentition (30 teeth)') : t('Canine adult dentition (42 teeth)')} · {t('Modified Triadan numbering')}</p>
    </div>
  )
}
