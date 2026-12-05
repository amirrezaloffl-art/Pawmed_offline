import { createPortal } from 'react-dom'
import { Printer } from 'lucide-react'
import { usePrefs } from '../../lib/prefs.jsx'
import { ownerName, speciesLabel, sexLabel, ageText, weightText } from '../../lib/format.js'
import { Modal } from '../../components/Modal.jsx'
import { Button } from '../../components/Button.jsx'
import { PhoneText } from '../../components/PhoneText.jsx'

// Printed documents use fixed paper colours (not theme tokens) so they look the
// same on screen preview, on paper and in a saved PDF.
export const INK = '#15202e'
export const MUTED = '#55636f'
export const FAINT = '#8b96a3'
export const RULE = '#e3e8ef'

export const S = {
  h2: { fontSize: 13, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.04em', color: MUTED, margin: '18px 0 8px', paddingBottom: 4, borderBottom: `1px solid ${RULE}` },
  label: { fontSize: 11, textTransform: 'uppercase', color: FAINT, fontWeight: 600 },
  text: { fontSize: 13, lineHeight: 1.6, whiteSpace: 'pre-wrap' },
  cell: { padding: '6px 8px', borderBottom: `1px solid ${RULE}`, fontSize: 12.5, verticalAlign: 'top' },
}

/** Letterhead + patient strip + body. Pure presentational; used for preview and print. */
export function Paper({ settings, title, meta, pet, owner, children, signature = true }) {
  const { t, dir, fmt } = usePrefs()
  const s = settings || {}
  const end = dir === 'rtl' ? 'left' : 'right'
  return (
    <div dir={dir} style={{ color: INK, background: '#fff', fontFamily: 'inherit', padding: 8, fontSize: 13 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, borderBottom: `2px solid ${INK}`, paddingBottom: 12, marginBottom: 14 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          {s.clinicLogo ? <img src={s.clinicLogo} alt="" style={{ height: 52, width: 52, objectFit: 'contain' }} /> : null}
          <div>
            <div style={{ fontSize: 19, fontWeight: 700 }}>{s.clinicName || 'PawMed'}</div>
            {s.clinicAddress ? <div style={{ fontSize: 11.5, color: MUTED }}>{s.clinicAddress}</div> : null}
            {s.clinicPhone ? <div style={{ fontSize: 11.5, color: MUTED }}><PhoneText value={s.clinicPhone} /></div> : null}
          </div>
        </div>
        <div style={{ textAlign: end }}>
          <div style={{ fontSize: 17, fontWeight: 700 }}>{t(title)}</div>
          {meta ? <div style={{ fontSize: 12, color: MUTED }}>{meta}</div> : null}
          <div style={{ fontSize: 11.5, color: FAINT }}>{t('Printed')} {fmt(new Date(), { mode: 'long' })}</div>
        </div>
      </div>

      {pet && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '6px 18px', marginBottom: 6, padding: '10px 12px', background: '#f5f8fb', borderRadius: 8 }}>
          <Info label={t('Patient')} value={pet.name} strong />
          <Info label={t('Species')} value={`${speciesLabel(pet.species)}${pet.breed ? ` · ${pet.breed}` : ''}`} />
          <Info label={t('Sex')} value={`${sexLabel(pet.sex)}${pet.neutered ? ` · ${t('Neutered')}` : ''}`} />
          <Info label={t('Age')} value={ageText(pet) || '—'} />
          <Info label={t('Weight')} value={pet.weightKg ? weightText(pet.weightKg) : '—'} />
          {pet.microchipId ? <Info label={t('Microchip')} value={pet.microchipId} /> : null}
          <Info label={t('Owner')} value={ownerName(owner) || '—'} strong />
          {owner?.phone ? <Info label={t('Phone')} value={<PhoneText value={owner.phone} />} /> : null}
        </div>
      )}

      {children}

      {signature && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 40 }}>
          <div style={{ width: 220, borderTop: `1px solid ${INK}`, paddingTop: 6, textAlign: 'center', fontSize: 12, color: MUTED }}>
            {t('Veterinarian signature & stamp')}
          </div>
        </div>
      )}
    </div>
  )
}

function Info({ label, value, strong }) {
  return (
    <div>
      <div style={S.label}>{label}</div>
      <div style={{ fontSize: 13, fontWeight: strong ? 700 : 400 }}>{value}</div>
    </div>
  )
}

/** Modal with an on-screen paper preview; Print sends only the sheet to the printer. */
export function PrintPreview({ open, onClose, title, children, toolbar }) {
  const { t } = usePrefs()
  if (!open) return null
  return (
    <>
      <Modal open onClose={onClose} size="lg" title={title}
        footer={<>
          <Button variant="ghost" onClick={onClose}>Close</Button>
          <Button icon={Printer} onClick={() => window.print()}>{t('Print / Save PDF')}</Button>
        </>}>
        {toolbar && <div className="mb-3">{toolbar}</div>}
        <div className="overflow-x-auto rounded-control border border-line bg-white p-3 shadow-sm sm:p-6">
          <div className="min-w-[540px]">{children}</div>
        </div>
      </Modal>
      {createPortal(<div className="print-sheet">{children}</div>, document.body)}
    </>
  )
}
