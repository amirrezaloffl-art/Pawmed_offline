import { useMemo, useState } from 'react'
import { ClipboardList, FileSignature, FileText, FlaskConical, LogOut as DischargeIcon, Pill, ShieldCheck } from 'lucide-react'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { fmtToman } from '../../lib/format.js'
import { Card } from '../../components/Card.jsx'
import { Checkbox, Field, Input, Select, Textarea } from '../../components/Field.jsx'
import { Paper, PrintPreview, S, MUTED, RULE } from './Paper.jsx'
import { deptSchema, labSchema, recordBlocks } from './recordSchema.js'
import { toIsoDay } from '../../lib/calendar.js'

const DOCS = [
  { id: 'summary', label: 'Visit summary', hint: 'Everything recorded on one day', icon: ClipboardList },
  { id: 'prescription', label: 'Prescription', hint: 'From an internal medicine visit', icon: Pill },
  { id: 'certificate', label: 'Vaccination certificate', hint: 'Full vaccine history', icon: ShieldCheck },
  { id: 'lab', label: 'Lab report', hint: 'One lab result with reference ranges', icon: FlaskConical },
  { id: 'consent', label: 'Consent form', hint: 'Surgery / anaesthesia consent', icon: FileSignature },
  { id: 'discharge', label: 'Discharge instructions', hint: 'Home care after a visit or stay', icon: DischargeIcon },
]

const day = toIsoDay // ISO or legacy Jalali "1405/06/06" → "YYYY-MM-DD"

/** Patient-profile card listing every printable document. */
export function DocumentsCard({ pet, owner }) {
  const { t } = usePrefs()
  const [doc, setDoc] = useState(null)
  return (
    <Card className="p-0">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3 text-section font-semibold text-ink-900 sm:px-5 sm:py-3.5">
        <FileText size={17} className="text-action-ink" aria-hidden />{t('Documents')}
      </div>
      <div className="grid grid-cols-1 gap-1 p-2 sm:grid-cols-2">
        {DOCS.map((d) => {
          const Icon = d.icon
          return (
            <button key={d.id} type="button" onClick={() => setDoc(d.id)}
              className="flex items-start gap-3 rounded-control px-3 py-2.5 text-start hover:bg-hover">
              <Icon size={17} className="mt-0.5 shrink-0 text-ink-450" aria-hidden />
              <span className="min-w-0">
                <span className="block text-base font-medium text-ink-900">{t(d.label)}</span>
                <span className="block text-caption text-ink-450">{t(d.hint)}</span>
              </span>
            </button>
          )
        })}
      </div>
      {doc && <DocumentDialog kind={doc} pet={pet} owner={owner} onClose={() => setDoc(null)} />}
    </Card>
  )
}

function DocumentDialog({ kind, pet, owner, onClose }) {
  const { t } = usePrefs()
  const pid = pet.id
  const settings = useApi('/settings')
  const medical = useApi('/medical-records')
  const dept = useApi(`/dept-records?pet_id=${pid}`)
  const labs = useApi(`/lab-results?pet_id=${pid}`)
  const vaccines = useApi(`/vaccines?pet_id=${pid}`)
  const invoices = useApi(kind === 'summary' ? '/invoices' : null)
  const admissions = useApi(kind === 'discharge' ? `/admissions?pet_id=${pid}` : null)
  const drugs = useApi('/drugs')
  const symptoms = useApi(kind === 'summary' ? '/symptoms' : null)

  const meds = useMemo(() => (medical.data || []).filter((r) => r.petId === pid && !r.archived)
    .sort((a, b) => (b.dateIso || '').localeCompare(a.dateIso || '')), [medical.data, pid])
  const drugName = useMemo(() => Object.fromEntries((drugs.data || []).map((d) => [d.id, d.name])), [drugs.data])
  const symptomName = useMemo(() => Object.fromEntries((symptoms.data || []).map((d) => [d.id, d.name])), [symptoms.data])

  const ctx = { onClose, title: t(DOCS.find((d) => d.id === kind)?.label) }
  const common = { ctx, settings: settings.data, pet, owner }
  let body = null
  if (kind === 'summary') body = <SummaryDoc {...common} meds={meds} dept={dept.data || []} labs={labs.data || []} vaccines={vaccines.data || []} invoices={(invoices.data || []).filter((i) => i.petId === pid && !i.archived)} drugName={drugName} symptomName={symptomName} />
  if (kind === 'prescription') body = <PrescriptionDoc {...common} meds={meds} drugName={drugName} />
  if (kind === 'certificate') body = <CertificateDoc {...common} vaccines={(vaccines.data || []).filter((v) => !v.archived)} />
  if (kind === 'lab') body = <LabDoc {...common} labs={labs.data || []} />
  if (kind === 'consent') body = <ConsentDoc {...common} />
  if (kind === 'discharge') body = <DischargeDoc {...common} admissions={admissions.data || []} drugName={drugName} />

  return body
}

function Preview({ ctx, toolbar, children }) {
  return <PrintPreview open onClose={ctx.onClose} title={ctx.title} toolbar={toolbar}>{children}</PrintPreview>
}

function Blocks({ blocks }) {
  const { t, fmt } = usePrefs()
  return blocks.map((b, i) => {
    if (b.kind === 'text') return (
      <div key={i} style={{ marginBottom: 8 }}>
        <div style={S.label}>{t(b.label)}</div>
        <div style={S.text}>{b.value}</div>
      </div>
    )
    if (b.kind === 'items') return (
      <div key={i} style={{ marginBottom: 8 }}>
        <div style={S.label}>{t(b.title)}</div>
        <div style={S.text}>{b.items.map((l) => `${l.name}${l.qty > 1 ? ` × ${l.qty}` : ''}`).join(' · ')}</div>
      </div>
    )
    return (
      <table key={i} style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 10 }}>
        {b.title && <caption style={{ ...S.label, textAlign: 'start', paddingBottom: 4 }}>{t(b.title)}</caption>}
        <tbody>
          {b.rows.map((r) => (
            <tr key={r.label}>
              <td style={{ ...S.cell, width: '38%', color: MUTED }}>{t(r.label)}</td>
              <td style={{ ...S.cell, fontWeight: 600 }}>{r.date ? fmt(r.value, { mode: 'short' }) : String(r.value)}</td>
              <td style={{ ...S.cell, color: MUTED, width: '30%' }} dir="ltr">{r.ref || ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  })
}

// ── Visit summary ─────────────────────────────────────────────────────────────

function SummaryDoc({ ctx, settings, pet, owner, meds, dept, labs, vaccines, invoices, drugName, symptomName }) {
  const { t, fmt } = usePrefs()
  const dates = useMemo(() => {
    const set = new Set()
    meds.forEach((r) => day(r.dateIso) && set.add(day(r.dateIso)))
    dept.forEach((r) => day(r.recordDateIso) && set.add(day(r.recordDateIso)))
    labs.forEach((r) => day(r.resultDateIso) && set.add(day(r.resultDateIso)))
    vaccines.forEach((v) => !v.archived && day(v.dateGivenIso) && set.add(day(v.dateGivenIso)))
    invoices.forEach((i) => day(i.dateIso) && set.add(day(i.dateIso)))
    return [...set].sort().reverse()
  }, [meds, dept, labs, vaccines, invoices])
  const [date, setDate] = useState('')
  const d = date || dates[0] || ''

  const on = (v) => day(v) === d
  const dayMeds = meds.filter((r) => on(r.dateIso))
  const dayDept = dept.filter((r) => on(r.recordDateIso))
  const dayLabs = labs.filter((r) => on(r.resultDateIso))
  const dayVac = vaccines.filter((v) => !v.archived && on(v.dateGivenIso))
  const dayInv = invoices.filter((i) => on(i.dateIso))
  const nothing = !dayMeds.length && !dayDept.length && !dayLabs.length && !dayVac.length && !dayInv.length

  return (
    <Preview ctx={ctx} toolbar={
      <Field label="Visit date" className="max-w-xs">
        <Select value={d} onChange={(e) => setDate(e.target.value)}>
          {!dates.length && <option value="">{t('No records yet')}</option>}
          {dates.map((x) => <option key={x} value={x}>{fmt(x, { mode: 'long' })}</option>)}
        </Select>
      </Field>}>
      <Paper settings={settings} title="Visit summary" meta={d ? fmt(d, { mode: 'long' }) : ''} pet={pet} owner={owner}>
        {nothing && <p style={{ color: MUTED }}>{t('Nothing recorded for this date.')}</p>}
        {dayMeds.map((r) => (
          <section key={`m${r.id}`}>
            <h2 style={S.h2}>{t('Internal medicine')}</h2>
            {r.symptoms?.length > 0 && <div style={{ marginBottom: 8 }}><div style={S.label}>{t('Symptoms')}</div><div style={S.text}>{r.symptoms.map((id) => symptomName[id] || id).join(' · ')}</div></div>}
            {r.diagnosis && <div style={{ marginBottom: 8 }}><div style={S.label}>{t('Diagnosis')}</div><div style={S.text}>{r.diagnosis}</div></div>}
            {r.prescriptions?.length > 0 && <RxTable rx={r.prescriptions} drugName={drugName} />}
            {day(r.followupDateIso) && <div style={{ fontSize: 12.5 }}><b>{t('Follow-up')}:</b> {fmt(r.followupDateIso, { mode: 'long' })}</div>}
          </section>
        ))}
        {dayDept.map((r) => {
          const { title, schema } = deptSchema(r.department)
          return <section key={`d${r.id}`}><h2 style={S.h2}>{t(title)}</h2><Blocks blocks={recordBlocks(schema, r.data)} /></section>
        })}
        {dayLabs.map((r) => {
          const { title, schema } = labSchema(r.testType)
          return <section key={`l${r.id}`}><h2 style={S.h2}>{t('Laboratory')} — {t(title)}</h2><Blocks blocks={recordBlocks(schema, r.data)} /></section>
        })}
        {dayVac.length > 0 && (
          <section><h2 style={S.h2}>{t('Vaccinations')}</h2>
            <div style={S.text}>{dayVac.map((v) => `${v.name}${v.nextDueIso ? ` — ${t('next due')} ${fmt(v.nextDueIso, { mode: 'short' })}` : ''}`).join('\n')}</div>
          </section>
        )}
        {dayInv.length > 0 && (
          <section><h2 style={S.h2}>{t('Charges')}</h2>
            {dayInv.map((i) => <div key={i.id} style={{ fontSize: 12.5 }}>{i.invoiceNumber}: {(i.lineItems || []).map((l) => l.name).join(', ')} — <b>{fmtToman(i.grandTotal)}</b></div>)}
          </section>
        )}
      </Paper>
    </Preview>
  )
}

function RxTable({ rx, drugName }) {
  const { t } = usePrefs()
  const th = { ...S.cell, ...S.label, borderBottom: `2px solid ${RULE}`, textAlign: 'start' }
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 10 }}>
      <thead><tr><th style={th}>℞ {t('Drug')}</th><th style={th}>{t('Dosage')}</th><th style={th}>{t('Frequency')}</th><th style={th}>{t('Duration')}</th></tr></thead>
      <tbody>
        {rx.map((p, i) => (
          <tr key={i}>
            <td style={{ ...S.cell, fontWeight: 600 }}>{drugName[p.drugId] || p.drugName || '—'}</td>
            <td style={S.cell}>{p.dosage || ''}</td><td style={S.cell}>{p.frequency || ''}</td><td style={S.cell}>{p.duration || ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// ── Prescription ──────────────────────────────────────────────────────────────

function PrescriptionDoc({ ctx, settings, pet, owner, meds, drugName }) {
  const { t, fmt } = usePrefs()
  const withRx = meds.filter((r) => r.prescriptions?.length)
  const [id, setId] = useState('')
  const [notes, setNotes] = useState('')
  const rec = withRx.find((r) => String(r.id) === id) || withRx[0]
  return (
    <Preview ctx={ctx} toolbar={
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Visit">
          <Select value={rec ? String(rec.id) : ''} onChange={(e) => setId(e.target.value)}>
            {!withRx.length && <option value="">{t('No prescriptions recorded')}</option>}
            {withRx.map((r) => <option key={r.id} value={r.id}>{fmt(r.dateIso, { mode: 'long' })}{r.diagnosis ? ` — ${r.diagnosis.slice(0, 40)}` : ''}</option>)}
          </Select>
        </Field>
        <Field label="Instructions for the owner"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} dir="auto" /></Field>
      </div>}>
      <Paper settings={settings} title="Prescription" meta={rec ? fmt(rec.dateIso, { mode: 'long' }) : ''} pet={pet} owner={owner}>
        {rec?.diagnosis && <div style={{ margin: '10px 0' }}><div style={S.label}>{t('Diagnosis')}</div><div style={S.text}>{rec.diagnosis}</div></div>}
        {rec ? <RxTable rx={rec.prescriptions} drugName={drugName} /> : <p style={{ color: MUTED }}>{t('No prescriptions recorded')}</p>}
        {notes && <div style={{ marginTop: 10 }}><div style={S.label}>{t('Instructions')}</div><div style={S.text}>{notes}</div></div>}
      </Paper>
    </Preview>
  )
}

// ── Vaccination certificate ───────────────────────────────────────────────────

function CertificateDoc({ ctx, settings, pet, owner, vaccines }) {
  const { t, fmt } = usePrefs()
  const rows = [...vaccines].sort((a, b) => (a.dateGivenIso || '').localeCompare(b.dateGivenIso || ''))
  const th = { ...S.cell, ...S.label, borderBottom: `2px solid ${RULE}`, textAlign: 'start' }
  return (
    <Preview ctx={ctx}>
      <Paper settings={settings} title="Vaccination certificate" pet={pet} owner={owner}>
        <p style={{ ...S.text, margin: '12px 0' }}>{t('This certifies that the animal described above has received the following vaccinations at this clinic.')}</p>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={th}>{t('Vaccine')}</th><th style={th}>{t('Batch')}</th><th style={th}>{t('Date given')}</th><th style={th}>{t('Next due')}</th><th style={th}>{t('Given by')}</th></tr></thead>
          <tbody>
            {rows.length ? rows.map((v) => (
              <tr key={v.id}>
                <td style={{ ...S.cell, fontWeight: 600 }}>{v.name}</td>
                <td style={S.cell} dir="ltr">{v.batchNumber || ''}</td>
                <td style={S.cell}>{fmt(v.dateGivenIso, { mode: 'short' })}</td>
                <td style={S.cell}>{v.nextDueIso ? fmt(v.nextDueIso, { mode: 'short' }) : ''}</td>
                <td style={S.cell}>{v.administeredBy || ''}</td>
              </tr>
            )) : <tr><td colSpan={5} style={{ ...S.cell, color: MUTED }}>{t('No vaccinations recorded yet.')}</td></tr>}
          </tbody>
        </table>
      </Paper>
    </Preview>
  )
}

// ── Lab report ────────────────────────────────────────────────────────────────

function LabDoc({ ctx, settings, pet, owner, labs }) {
  const { t, fmt } = usePrefs()
  const rows = labs.filter((r) => r.testType !== 'patient')
    .sort((a, b) => (b.resultDateIso || '').localeCompare(a.resultDateIso || ''))
  const [id, setId] = useState('')
  const rec = rows.find((r) => String(r.id) === id) || rows[0]
  const sch = rec ? labSchema(rec.testType) : null
  return (
    <Preview ctx={ctx} toolbar={
      <Field label="Test" className="max-w-md">
        <Select value={rec ? String(rec.id) : ''} onChange={(e) => setId(e.target.value)}>
          {!rows.length && <option value="">{t('No lab results yet')}</option>}
          {rows.map((r) => <option key={r.id} value={r.id}>{t(labSchema(r.testType).title)} — {fmt(r.resultDateIso, { mode: 'short' })}</option>)}
        </Select>
      </Field>}>
      <Paper settings={settings} title="Laboratory report" meta={rec ? `${t(sch.title)} · ${fmt(rec.resultDateIso, { mode: 'long' })}` : ''} pet={pet} owner={owner}>
        {rec ? <div style={{ marginTop: 12 }}><Blocks blocks={recordBlocks(sch.schema, rec.data)} /></div> : <p style={{ color: MUTED }}>{t('No lab results yet')}</p>}
      </Paper>
    </Preview>
  )
}

// ── Consent form ──────────────────────────────────────────────────────────────

function ConsentDoc({ ctx, settings, pet, owner }) {
  const { t } = usePrefs()
  const [procedure, setProcedure] = useState('')
  const [cost, setCost] = useState('')
  const [anaesthesia, setAnaesthesia] = useState(true)
  const [risks, setRisks] = useState(t('I understand that every anaesthetic and surgical procedure carries some risk, including complications and, rarely, death. The veterinarian has explained the procedure, its risks, alternatives and expected cost, and I have had the chance to ask questions.'))
  return (
    <Preview ctx={ctx} toolbar={
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Procedure"><Input value={procedure} onChange={(e) => setProcedure(e.target.value)} placeholder="e.g. Ovariohysterectomy" /></Field>
        <Field label="Estimated cost" unit="Toman"><Input value={cost} onChange={(e) => setCost(e.target.value)} inputMode="numeric" /></Field>
        <Field label="Consent text" className="sm:col-span-2"><Textarea rows={3} value={risks} onChange={(e) => setRisks(e.target.value)} dir="auto" /></Field>
        <Checkbox label="Includes general anaesthesia" checked={anaesthesia} onChange={setAnaesthesia} />
      </div>}>
      <Paper settings={settings} title="Consent form" pet={pet} owner={owner} signature={false}>
        <div style={{ marginTop: 14 }}>
          <div style={S.label}>{t('Procedure')}</div>
          <div style={{ fontSize: 15, fontWeight: 700, minHeight: 22, borderBottom: `1px dotted ${MUTED}` }}>{procedure || ' '}</div>
        </div>
        <p style={{ ...S.text, marginTop: 14 }}>
          {t('I, the owner (or authorised agent) of the animal above, authorise the veterinary team to perform the procedure named above')}
          {anaesthesia ? ` ${t('under general anaesthesia')}` : ''}{t(', together with any treatment the veterinarian considers necessary during it.')}
        </p>
        <p style={S.text}>{risks}</p>
        {cost && <p style={S.text}><b>{t('Estimated cost')}:</b> {cost} {t('Toman')}</p>}
        <p style={S.text}>{t('I agree to pay the clinic’s fees for these services.')}</p>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 24, marginTop: 48 }}>
          {[t('Owner signature'), t('Date'), t('Veterinarian')].map((l) => (
            <div key={l} style={{ flex: 1, borderTop: `1px solid #15202e`, paddingTop: 6, textAlign: 'center', fontSize: 12, color: MUTED }}>{l}</div>
          ))}
        </div>
      </Paper>
    </Preview>
  )
}

// ── Discharge instructions ────────────────────────────────────────────────────

function DischargeDoc({ ctx, settings, pet, owner, admissions }) {
  const { t, fmt, phone } = usePrefs()
  const [admId, setAdmId] = useState('')
  const adm = admissions.find((a) => String(a.id) === admId) || null
  const [text, setText] = useState('')
  const [nextVisit, setNextVisit] = useState('')
  const meds = (adm?.treatments || []).filter((x) => x.homeCare)
  return (
    <Preview ctx={ctx} toolbar={
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Hospital stay">
          <Select value={admId} onChange={(e) => setAdmId(e.target.value)}>
            <option value="">{t('— None (outpatient) —')}</option>
            {admissions.map((a) => <option key={a.id} value={a.id}>{fmt(a.admittedAtIso, { mode: 'short' })}{a.reason ? ` — ${a.reason.slice(0, 40)}` : ''}</option>)}
          </Select>
        </Field>
        <Field label="Next visit"><Input type="date" value={nextVisit} onChange={(e) => setNextVisit(e.target.value)} /></Field>
        <Field label="Home-care instructions" className="sm:col-span-2"><Textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} dir="auto" placeholder="Rest, feeding, wound care, medication…" /></Field>
      </div>}>
      <Paper settings={settings} title="Discharge instructions" meta={adm?.dischargedAtIso ? fmt(adm.dischargedAtIso, { mode: 'long' }) : ''} pet={pet} owner={owner}>
        {adm && (
          <section>
            <h2 style={S.h2}>{t('Hospital stay')}</h2>
            <div style={S.text}>{fmt(adm.admittedAtIso, { mode: 'long' })}{adm.dischargedAtIso ? ` → ${fmt(adm.dischargedAtIso, { mode: 'long' })}` : ''}</div>
            {adm.reason && <div style={S.text}><b>{t('Reason')}:</b> {adm.reason}</div>}
            {adm.dischargeNotes && <div style={S.text}>{adm.dischargeNotes}</div>}
            {adm.diet && <div style={S.text}><b>{t('Diet')}:</b> {adm.diet}</div>}
          </section>
        )}
        {meds.length > 0 && (
          <section><h2 style={S.h2}>{t('Medication at home')}</h2>
            <div style={S.text}>{meds.map((m) => `${m.name}${m.dose ? ` — ${m.dose}` : ''}${m.route ? ` (${m.route})` : ''}${m.times?.length ? ` · ${m.times.join(', ')}` : ''}`).join('\n')}</div>
          </section>
        )}
        <section><h2 style={S.h2}>{t('Home care')}</h2><div style={{ ...S.text, minHeight: 60 }}>{text}</div></section>
        {nextVisit && <p style={{ ...S.text, marginTop: 10 }}><b>{t('Next visit')}:</b> {fmt(nextVisit, { mode: 'long' })}</p>}
        <p style={{ ...S.text, marginTop: 14, color: MUTED }}>{t('Call the clinic straight away if your pet stops eating, vomits repeatedly, has difficulty breathing, or the wound becomes red, swollen or discharges.')}{settings?.clinicPhone ? ` ${phone(settings.clinicPhone)}` : ''}</p>
      </Paper>
    </Preview>
  )
}
