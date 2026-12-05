import { usePrefs } from '../../lib/prefs.jsx'

// Lateral quadruped schematic (head to the left). Regions are simple shapes so the
// map works for dogs, cats and other small animals alike.
export const REGIONS = [
  { id: 'head', label: 'Head', shape: <ellipse cx="58" cy="62" rx="34" ry="26" /> },
  { id: 'neck', label: 'Neck', shape: <rect x="88" y="56" width="34" height="34" rx="10" /> },
  { id: 'thorax', label: 'Thorax', shape: <rect x="122" y="54" width="78" height="66" rx="18" /> },
  { id: 'abdomen', label: 'Abdomen', shape: <rect x="200" y="58" width="74" height="60" rx="18" /> },
  { id: 'pelvis', label: 'Pelvis', shape: <rect x="274" y="56" width="44" height="54" rx="14" /> },
  { id: 'spine', label: 'Spine', shape: <rect x="118" y="40" width="200" height="12" rx="6" /> },
  { id: 'tail', label: 'Tail', shape: <path d="M318 62 C350 50 372 34 388 18 L396 26 C380 44 356 64 322 76 Z" /> },
  { id: 'forelimb_l', label: 'Left forelimb', shape: <rect x="130" y="122" width="20" height="76" rx="8" /> },
  { id: 'forelimb_r', label: 'Right forelimb', shape: <rect x="156" y="122" width="20" height="76" rx="8" /> },
  { id: 'hindlimb_l', label: 'Left hindlimb', shape: <rect x="270" y="112" width="20" height="86" rx="8" /> },
  { id: 'hindlimb_r', label: 'Right hindlimb', shape: <rect x="296" y="112" width="20" height="86" rx="8" /> },
]
export const regionLabel = (id) => REGIONS.find((r) => r.id === id)?.label || id

/** value: ["thorax", "forelimb_l", …] */
export function BodyMap({ value = [], onChange }) {
  const { t } = usePrefs()
  const sel = new Set(value)
  const toggle = (id) => { const n = new Set(sel); n.has(id) ? n.delete(id) : n.add(id); onChange([...n]) }
  return (
    <div className="grid gap-3 md:grid-cols-[minmax(0,420px)_1fr] md:items-start">
      <svg viewBox="0 0 410 210" className="w-full max-w-[420px] rounded-control border border-line bg-sunken" role="group" aria-label={t('Body map')}>
        {REGIONS.map((r) => {
          const on = sel.has(r.id)
          return (
            <g key={r.id} role="checkbox" aria-checked={on} aria-label={t(r.label)} tabIndex={0}
              onClick={() => toggle(r.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(r.id) } }}
              className="cursor-pointer outline-none [&:focus-visible>*]:stroke-[3]"
              style={{ fill: on ? 'var(--sev-moderate)' : 'var(--surface-hover)', fillOpacity: on ? 0.75 : 1, stroke: on ? 'var(--sev-moderate)' : 'var(--line-strong)', strokeWidth: 1.5 }}>
              {r.shape}
              <title>{t(r.label)}</title>
            </g>
          )
        })}
      </svg>
      <div className="flex flex-wrap content-start gap-1.5">
        {REGIONS.map((r) => (
          <button key={r.id} type="button" onClick={() => toggle(r.id)} aria-pressed={sel.has(r.id)}
            className={`rounded-full border px-2.5 py-1 text-caption font-medium transition-colors ${sel.has(r.id) ? 'border-transparent text-on-action' : 'border-line-strong text-ink-600 hover:bg-hover'}`}
            style={sel.has(r.id) ? { background: 'var(--sev-moderate)' } : undefined}>
            {t(r.label)}
          </button>
        ))}
      </div>
    </div>
  )
}
