import { useMemo, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { Pencil, Phone, Mail, MapPin, Stethoscope, Scissors, Scan, FlaskConical, MessageSquareText } from 'lucide-react'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { usePageMeta } from '../../shell/crumbs.jsx'
import { PageHeader, LoadError } from '../../components/PageHeader.jsx'
import { Card } from '../../components/Card.jsx'
import { Button } from '../../components/Button.jsx'
import { Spinner } from '../../components/Feedback.jsx'
import { DateText } from '../../components/DateText.jsx'
import { PhoneText } from '../../components/PhoneText.jsx'
import { PawIcon, ToothIcon } from '../../components/icons.jsx'
import { speciesLabel, SPECIES_EMOJI, sexLabel, ageText, weightText, ownerName, sentence } from '../../lib/format.js'
import { PatientFormModal } from './PatientFormModal.jsx'
import { VaccinesCard } from '../vaccines/VaccinesCard.jsx'
import { WeightTrendCard } from './WeightTrendCard.jsx'
import { DocumentsCard } from '../documents/Documents.jsx'
import { AttachmentsCard } from '../attachments/AttachmentsCard.jsx'
import { PatientAlerts } from '../alerts/PatientAlerts.jsx'
import { RecordHistory } from '../activity/AuditTrail.jsx'
import { ComposeModal } from '../reminders/Reminders.jsx'

function Fact({ label, children }) {
  const { t } = usePrefs()
  return (
    <div className="min-w-0">
      <div className="text-micro font-medium uppercase tracking-wide text-ink-300">{t(label)}</div>
      <div className="mt-0.5 text-base text-ink-900">{children ?? '—'}</div>
    </div>
  )
}

const DEPARTMENTS = [
  { to: 'internal', label: 'Internal', icon: Stethoscope },
  { to: 'surgery', label: 'Surgery', icon: Scissors },
  { to: 'radiology', label: 'Radiology', icon: Scan },
  { to: 'laboratory', label: 'Laboratory', icon: FlaskConical },
  { to: 'dental', label: 'Dental', icon: ToothIcon },
]

export default function PatientProfile() {
  const { id } = useParams()
  const { t } = usePrefs()
  const navigate = useNavigate()
  const pet = useApi(`/pets/${id}`)
  const owners = useApi('/owners')
  const [editing, setEditing] = useState(false)
  const [messaging, setMessaging] = useState(false)

  const owner = useMemo(() => (owners.data || []).find((o) => o.id === pet.data?.ownerId) || {}, [owners.data, pet.data])
  usePageMeta(pet.data?.name || 'Patient', [{ label: 'Patients', to: '/patients' }, { label: pet.data?.name || '…' }])

  if (pet.loading) return <Spinner />
  if (pet.error) return <LoadError error={pet.error} onRetry={pet.reload} />
  const p = pet.data
  if (!p) return null

  return (
    <div className="anim-fade">
      <PageHeader title={p.name}
        subtitle={[speciesLabel(p.species), p.breed, sexLabel(p.sex), ageText(p)].filter((x) => x && x !== '—').join(' · ')}
        actions={<>
          <Button variant="secondary" icon={MessageSquareText} onClick={() => setMessaging(true)}>Message owner</Button>
          <RecordHistory table="pets" rowId={p.id} size="md" />
          <Button variant="secondary" icon={Pencil} onClick={() => setEditing(true)}>Edit</Button>
        </>} />
      <PatientAlerts pet={p} manage className="-mt-2 mb-4" />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Patient card */}
        <Card className="p-5 lg:col-span-2" data-tour="profile-patient">
          <div className="flex items-center gap-4">
            {p.photo
              ? <img src={p.photo} alt="" className="h-16 w-16 rounded-full object-cover" />
              : <span className="flex h-16 w-16 items-center justify-center rounded-full bg-sunken text-hero" aria-hidden>{SPECIES_EMOJI[p.species] || '🐾'}</span>}
            <div className="min-w-0">
              <div className="text-section font-semibold text-ink-900">{p.name}</div>
              <div className="text-sm text-ink-450">{[speciesLabel(p.species), p.breed].filter(Boolean).join(' · ') || 'Patient'}</div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {p.neutered && <span className="rounded-full bg-sunken px-2 py-0.5 text-micro text-ink-600">{t('Neutered')}</span>}
                {p.surgeryHistory && <span className="rounded-full bg-sunken px-2 py-0.5 text-micro text-ink-600">{t('Prior surgery')}</span>}
                {p.behavior && <span className="rounded-full bg-sunken px-2 py-0.5 text-micro text-ink-600">{t(sentence(p.behavior))}</span>}
              </div>
            </div>
          </div>

          <hr className="hairline my-5" />

          <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
            <Fact label="Sex">{sexLabel(p.sex)}</Fact>
            <Fact label="Age">{ageText(p)}</Fact>
            <Fact label="Birth date">{p.birthDateIso ? <DateText value={p.birthDateIso} /> : '—'}</Fact>
            <Fact label="Weight">{weightText(p.weightKg)}</Fact>
            <Fact label="Behavior">{p.behavior ? t(sentence(p.behavior)) : '—'}</Fact>
            <Fact label="Microchip">{p.microchipId || '—'}</Fact>
            <Fact label="Eye color">{p.eyeColor || '—'}</Fact>
            <Fact label="Body shape">{p.bodyShape ? t(sentence(p.bodyShape)) : '—'}</Fact>
            <Fact label="Body colors">{(p.bodyColors || []).map((c) => t(sentence(c))).join('، ') || '—'}</Fact>
          </div>

          {(p.allergies?.length || p.preExistingConditions?.length) ? (
            <>
              <hr className="hairline my-5" />
              <div className="grid gap-4 sm:grid-cols-2">
                <Fact label="Allergies">{p.allergies?.length ? p.allergies.join(', ') : '—'}</Fact>
                <Fact label="Pre-existing conditions">{p.preExistingConditions?.length ? p.preExistingConditions.join(', ') : '—'}</Fact>
              </div>
            </>
          ) : null}
        </Card>

        {/* Owner card */}
        <Card className="p-5" data-tour="profile-owner">
          <div className="text-caption font-medium uppercase tracking-wide text-ink-450">{t('Owner')}</div>
          <div className="mt-2 text-card font-semibold text-ink-900">{ownerName(owner) || '—'}</div>
          {owner.fileNumber && <div className="mt-0.5 text-caption text-ink-450 tnum">{t('File #')}{owner.fileNumber}</div>}
          <div className="mt-3 space-y-2 text-sm text-ink-600">
            {owner.phone && <div className="flex items-center gap-2"><Phone size={14} className="text-ink-300" /><PhoneText value={owner.phone} /></div>}
            {owner.email && <div className="flex items-center gap-2"><Mail size={14} className="text-ink-300" />{owner.email}</div>}
            {owner.address && <div className="flex items-start gap-2"><MapPin size={14} className="mt-0.5 text-ink-300" /><span>{owner.address}</span></div>}
            {!owner.phone && !owner.email && !owner.address && <div className="text-ink-300">{t('No contact details.')}</div>}
          </div>
        </Card>
      </div>

      {/* Weight trend + vaccinations */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2" data-tour="profile-health">
        <WeightTrendCard petId={p.id} currentWeightKg={p.weightKg} />
        <VaccinesCard petId={p.id} />
      </div>

      {/* Printable documents + files */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2" data-tour="profile-files">
        <DocumentsCard pet={p} owner={owner} />
        <AttachmentsCard petId={p.id} />
      </div>

      {/* Department quick actions */}
      <div className="mt-4" data-tour="profile-records">
        <div className="mb-2 text-caption font-medium uppercase tracking-wide text-ink-450">{t('Open a record')}</div>
        <div className="flex flex-wrap gap-2">
          {DEPARTMENTS.map((d) => (
            <Link key={d.to} to={`/departments/${d.to}?petId=${p.id}`}
              className="glass inline-flex items-center gap-2 rounded-control px-3.5 py-2 text-sm font-medium text-ink-900 hover:bg-hover">
              <d.icon size={16} className="text-action-ink" /> {t(d.label)}
            </Link>
          ))}
        </div>
      </div>

      {messaging && <ComposeModal petId={p.id} onClose={() => setMessaging(false)} onSaved={() => setMessaging(false)} />}
      {editing && (
        <PatientFormModal open existing={p} owners={owners.data || []} onClose={() => setEditing(false)}
          onSaved={() => { setEditing(false); pet.reload(); owners.reload() }} />
      )}
    </div>
  )
}
