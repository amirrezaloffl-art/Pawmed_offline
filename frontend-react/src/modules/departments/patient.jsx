import { PatientAlerts } from '../alerts/PatientAlerts.jsx'
import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { PageHeader } from '../../components/PageHeader.jsx'
import { Card } from '../../components/Card.jsx'
import { Input } from '../../components/Field.jsx'
import { EmptyState } from '../../components/Feedback.jsx'
import { usePrefs } from '../../lib/prefs.jsx'
import { PhoneText } from '../../components/PhoneText.jsx'
import { speciesLabel, SPECIES_EMOJI, sexLabel, ageText, weightText, ownerName } from '../../lib/format.js'

/** Selected-patient bar shown above a department record. */
export function PatientBar({ pet, owner }) {
  return (
    <div className="mb-4">
    <Card data-tour="dept-patient" className="flex items-center gap-4 p-4">
      {pet.photo ? <img src={pet.photo} alt="" className="h-12 w-12 rounded-full object-cover" />
        : <span className="flex h-12 w-12 items-center justify-center rounded-full bg-sunken text-metric" aria-hidden>{SPECIES_EMOJI[pet.species] || '🐾'}</span>}
      <div className="min-w-0 flex-1">
        <div className="text-card font-semibold text-ink-900">{pet.name}</div>
        <div className="truncate text-caption text-ink-450">
          {[speciesLabel(pet.species), pet.breed, sexLabel(pet.sex), ageText(pet), weightText(pet.weightKg)].filter((x) => x && x !== '—').join(' · ')}
        </div>
      </div>
      {owner && <div className="hidden text-end sm:block">
        <div className="text-sm text-ink-900">{ownerName(owner)}</div>
        <div className="text-caption text-ink-450">{owner.phone ? <PhoneText value={owner.phone} /> : (owner.fileNumber || '')}</div>
      </div>}
    </Card>
    <PatientAlerts pet={pet} className="mt-2" />
    </div>
  )
}

/** Search + recently-added picker shown when no patient is selected. */
export function PatientPicker({ title, subtitle, pets, owners, onPick }) {
  const { t, phone } = usePrefs()
  const [q, setQ] = useState('')
  const ownerById = useMemo(() => { const m = {}; (owners.data || []).forEach((o) => { m[o.id] = o }); return m }, [owners.data])
  const list = useMemo(() => {
    const rows = (pets.data || []).filter((p) => !p.archived).map((p) => ({ ...p, _o: ownerById[p.ownerId] || {} }))
    const s = q.trim().toLowerCase()
    if (!s) return rows.slice().sort((a, b) => (b.id || 0) - (a.id || 0)).slice(0, 8)
    return rows.filter((p) => [p.name, p.breed, ownerName(p._o), p._o.phone, p._o.fileNumber]
      .some((v) => String(v || '').toLowerCase().includes(s)))
  }, [pets.data, ownerById, q])

  return (
    <div className="anim-fade">
      <PageHeader title={title} subtitle={subtitle} />
      <Card data-tour="dept-picker" className="mx-auto max-w-2xl p-5">
        <p className="mb-3 text-base text-ink-450">{t('Select a patient to start a record.')}</p>
        <div className="relative mb-3">
          <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-450" aria-hidden />
          <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by pet, owner, phone or file #" className="ps-9" />
        </div>
        {!q && <div className="mb-2 text-caption font-medium uppercase tracking-wide text-ink-450">{t('Recently added')}</div>}
        {list.length === 0 ? <EmptyState compact title="No matching patients." /> : (
          <ul className="space-y-1.5">
            {list.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => onPick(p.id)}
                  className="flex w-full items-center gap-3 rounded-control border border-line bg-surface px-3 py-2.5 text-start hover:border-action hover:bg-hover">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sunken text-base">{SPECIES_EMOJI[p.species] || '🐾'}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-medium text-ink-900">{p.name}</span>
                    <span className="block truncate text-caption text-ink-450">{[speciesLabel(p.species), p.breed, ownerName(p._o), phone(p._o.phone)].filter(Boolean).join(' · ')}</span>
                  </span>
                  {p._o.fileNumber && <span className="rounded-full bg-sunken px-2 py-0.5 text-micro text-ink-450 tnum">{p._o.fileNumber}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
