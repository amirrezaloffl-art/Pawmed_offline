import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Plus, Search } from 'lucide-react'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { usePageMeta } from '../../shell/crumbs.jsx'
import { PageHeader, LoadError } from '../../components/PageHeader.jsx'
import { Button } from '../../components/Button.jsx'
import { Card } from '../../components/Card.jsx'
import { Input } from '../../components/Field.jsx'
import { DataTable } from '../../components/DataTable.jsx'
import { EmptyState, Spinner } from '../../components/Feedback.jsx'
import { PawIcon } from '../../components/icons.jsx'
import { speciesLabel, SPECIES_EMOJI, sexLabel, ageText, weightText, ownerName } from '../../lib/format.js'
import { PatientFormModal } from './PatientFormModal.jsx'

function Thumb({ pet }) {
  return pet.photo ? (
    <img src={pet.photo} alt="" className="h-9 w-9 rounded-full object-cover" loading="lazy" />
  ) : (
    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sunken text-base" aria-hidden>
      {SPECIES_EMOJI[pet.species] || '🐾'}
    </span>
  )
}

export default function PatientsList() {
  usePageMeta('Patients', [{ label: 'Patients' }])
  const { t, plural, phone } = usePrefs()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState(() => params.get('q') || '')
  // Re-read ?q= on navigation (e.g. from the command palette while already on this page).
  useEffect(() => { if (params.has('q')) setQ(params.get('q') || '') }, [params])
  const adding = params.get('new') === '1'

  const pets = useApi('/pets')
  const owners = useApi('/owners')

  const ownerById = useMemo(() => {
    const m = {}; (owners.data || []).forEach((o) => { m[o.id] = o }); return m
  }, [owners.data])

  const rows = useMemo(() => {
    const list = (pets.data || []).filter((p) => !p.archived).map((p) => {
      const o = ownerById[p.ownerId] || {}
      return { ...p, _owner: o, _ownerName: ownerName(o), _phone: o.phone || '', _file: o.fileNumber || '' }
    })
    const s = q.trim().toLowerCase()
    if (!s) return list
    return list.filter((p) => [p.name, p.breed, speciesLabel(p.species), p._ownerName, p._phone, p._file]
      .some((v) => String(v || '').toLowerCase().includes(s)))
  }, [pets.data, ownerById, q])

  const loading = pets.loading || owners.loading
  const closeAdd = () => { params.delete('new'); setParams(params, { replace: true }) }

  return (
    <div className="anim-fade">
      <PageHeader title="Patients"
        subtitle={pets.data ? `${plural(rows.length, 'patient', 'patients')}${q ? ` · ${t('matching “{q}”', { q })}` : ''}` : ' '}
        actions={<Button icon={Plus} onClick={() => setParams({ new: '1' })}>Add a patient</Button>} />

      <Card className="p-0">
        <div className="flex items-center gap-3 border-b border-line p-4">
          <div className="relative w-full max-w-md" data-tour="patients-search">
            <Search size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-450" aria-hidden />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by pet, owner, phone or file #" className="ps-9" aria-label={t('Search patients')} />
          </div>
        </div>
        <div className="p-2" data-tour="patients-table">
          {loading ? <Spinner /> : pets.error ? <LoadError error={pets.error} onRetry={pets.reload} /> : (
            <DataTable
              dim={pets.refreshing}
              rows={rows}
              onRowClick={(p) => navigate(`/patients/${p.id}`)}
              empty={q ? (
                <EmptyState title="No patient matches that search." hint="Try the owner’s name or phone number." />
              ) : (
                <EmptyState icon={PawIcon} title="No patients yet." hint="Add a patient to start recording visits and department records."
                  action={<Button icon={Plus} onClick={() => setParams({ new: '1' })}>Add a patient</Button>} />
              )}
              columns={[
                { key: 'thumb', label: '', sortable: false, width: 56, render: (p) => <Thumb pet={p} /> },
                {
                  key: 'name', label: 'Name', primary: true,
                  render: (p) => (
                    <div className="min-w-0">
                      <div className="font-medium text-ink-900">{p.name}</div>
                      {(p._ownerName || p._phone) && <div className="truncate text-caption text-ink-450">{[p._ownerName, phone(p._phone)].filter(Boolean).join(' · ')}</div>}
                    </div>
                  ),
                },
                { key: 'species', label: 'Species', render: (p) => speciesLabel(p.species) },
                { key: 'breed', label: 'Breed', render: (p) => p.breed || '—' },
                { key: 'sex', label: 'Sex', render: (p) => sexLabel(p.sex) },
                { key: 'age', label: 'Age', sortValue: (p) => p.ageYears ?? -1, render: (p) => ageText(p) },
                { key: 'weight', label: 'Weight', unit: 'kg', align: 'right', sortValue: (p) => parseFloat(p.weightKg) || 0, render: (p) => weightText(p.weightKg) },
                { key: 'file', label: 'File #', render: (p) => p._file || '—' },
              ]}
            />
          )}
        </div>
      </Card>

      {adding && (
        <PatientFormModal open owners={owners.data || []} onClose={closeAdd}
          onSaved={(p) => { closeAdd(); pets.reload(); owners.reload(); navigate(`/patients/${p.id}`) }} />
      )}
    </div>
  )
}
