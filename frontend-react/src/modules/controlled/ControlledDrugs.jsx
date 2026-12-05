import { useMemo, useState } from 'react'
import { Lock, Plus, Printer } from 'lucide-react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/useApi.js'
import { usePrefs } from '../../lib/prefs.jsx'
import { useCurrentUser } from '../../lib/user.jsx'
import { usePageMeta } from '../../shell/crumbs.jsx'
import { PageHeader, LoadError } from '../../components/PageHeader.jsx'
import { Card } from '../../components/Card.jsx'
import { Button } from '../../components/Button.jsx'
import { Field, Input, Select, Textarea } from '../../components/Field.jsx'
import { EmptyState, Notice, Spinner } from '../../components/Feedback.jsx'
import { DateText } from '../../components/DateText.jsx'
import { DataTable } from '../../components/DataTable.jsx'
import { Modal } from '../../components/Modal.jsx'
import { Paper, PrintPreview, S, RULE } from '../documents/Paper.jsx'

const KINDS = { receive: 'Received', dispense: 'Dispensed', waste: 'Wasted', adjust: 'Adjustment' }
const KIND_TONE = { receive: 'var(--sev-normal)', dispense: 'var(--action-ink)', waste: 'var(--sev-moderate)', adjust: 'var(--ink-450)' }
const SIGN = { receive: 1, dispense: -1, waste: -1, adjust: 1 }

export default function ControlledDrugs() {
  usePageMeta('Controlled drugs', [{ label: 'Controlled drugs' }])
  const { t, digits } = usePrefs()
  const { can } = useCurrentUser()
  const [drug, setDrug] = useState('')
  const [adding, setAdding] = useState(false)
  const [printing, setPrinting] = useState(false)
  const entries = useApi('/controlled-drugs')
  const balances = useApi('/controlled-drugs/balances')
  const pets = useApi('/pets')
  const settings = useApi(printing ? '/settings' : null)
  const petById = useMemo(() => Object.fromEntries((pets.data || []).map((p) => [p.id, p])), [pets.data])
  const rows = (entries.data || []).filter((e) => !drug || e.drugName === drug)
  const reload = () => { entries.reload(); balances.reload() }
  const canEdit = can('edit_clinical')

  return (
    <div className="anim-fade">
      <PageHeader title="Controlled drugs" subtitle="Register of receipts, use and waste — entries can't be edited or deleted"
        actions={<>
          <Button variant="secondary" icon={Printer} onClick={() => setPrinting(true)} disabled={!rows.length}>Print register</Button>
          {canEdit && <Button icon={Plus} onClick={() => setAdding(true)}>New entry</Button>}
        </>} />

      {balances.loading ? <Spinner /> : balances.error ? <LoadError error={balances.error} onRetry={balances.reload} /> : (
        (balances.data || []).length > 0 && (
          <div data-tour="controlled-balances" className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {balances.data.map((b) => (
              <button key={b.drugName} type="button" onClick={() => setDrug(drug === b.drugName ? '' : b.drugName)}
                className={`glass p-3.5 text-start transition-colors hover:bg-hover ${drug === b.drugName ? 'ring-1 ring-action' : ''}`}>
                <div className="truncate text-micro font-medium uppercase tracking-wide text-ink-450">{b.drugName}</div>
                <div className={`mt-1 text-[18px] font-semibold tnum ${b.balance <= 0 ? 'text-sev-severe' : 'text-ink-900'}`}>{digits(b.balance)}<span className="unit">{b.unit}</span></div>
                <div className="text-micro text-ink-450"><DateText value={b.lastIso} /></div>
              </button>
            ))}
          </div>
        )
      )}

      <Card data-tour="controlled-register" className="p-2">
        {drug && <div className="flex items-center justify-between px-2 pb-2 pt-1 text-sm text-ink-600">{t('Showing')} <b className="mx-1">{drug}</b><button type="button" className="ms-auto text-action-ink hover:underline" onClick={() => setDrug('')}>{t('Show all')}</button></div>}
        {entries.loading ? <Spinner /> : entries.error ? <LoadError error={entries.error} onRetry={entries.reload} /> : (
          <DataTable rows={rows} initialSort={{ key: 'atIso', dir: 'desc' }} rowLabel={(r) => r.drugName}
            empty={<EmptyState icon={Lock} title="The register is empty." hint="Record received stock first, then each dose dispensed or wasted." />}
            columns={[
              { key: 'atIso', label: 'When', sortValue: (r) => r.atIso, render: (r) => <span className="tnum"><DateText value={r.atIso} /> <span className="text-ink-450">{digits((r.atIso || '').slice(11, 16))}</span></span> },
              { key: 'drugName', label: 'Drug', primary: true },
              { key: 'kind', label: 'Entry', render: (r) => <span className="text-sm font-medium" style={{ color: KIND_TONE[r.kind] }}>{t(KINDS[r.kind] || r.kind)}</span> },
              { key: 'quantity', label: 'Quantity', align: 'right', sortValue: (r) => Number(r.quantity) * (SIGN[r.kind] || 1),
                render: (r) => <span className="tnum">{SIGN[r.kind] < 0 ? '−' : '+'}{digits(r.quantity)} {r.unit}</span> },
              { key: 'pet', label: 'Patient', render: (r) => (r.petId ? petById[r.petId]?.name || `#${r.petId}` : '—') },
              { key: 'recordedBy', label: 'By', render: (r) => r.recordedBy || '—' },
              { key: 'witness', label: 'Witness', render: (r) => r.witness || '—' },
              { key: 'note', label: 'Note', sortable: false, render: (r) => [r.batchNumber && `${t('Batch')} ${r.batchNumber}`, r.supplier, r.note].filter(Boolean).join(' · ') || '—' },
            ]} />
        )}
      </Card>

      {adding && <EntryModal names={(balances.data || []).map((b) => b) } pets={pets.data || []} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload() }} />}
      {printing && (
        <PrintPreview open title={t('Controlled-drug register')} onClose={() => setPrinting(false)}>
          <Paper settings={settings.data} title="Controlled-drug register" meta={drug || t('All drugs')}>
            <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 12 }}>
              <thead><tr>{['When', 'Drug', 'Entry', 'Quantity', 'Patient', 'By', 'Witness', 'Note'].map((h) => <th key={h} style={{ ...S.cell, ...S.label, borderBottom: `2px solid ${RULE}`, textAlign: 'start' }}>{t(h)}</th>)}</tr></thead>
              <tbody>
                {[...rows].sort((a, b) => (a.atIso || '').localeCompare(b.atIso || '')).map((r) => (
                  <tr key={r.id}>
                    <td style={S.cell}>{(r.atIso || '').replace('T', ' ').slice(0, 16)}</td>
                    <td style={S.cell}>{r.drugName}</td><td style={S.cell}>{t(KINDS[r.kind])}</td>
                    <td style={S.cell}>{SIGN[r.kind] < 0 ? '−' : '+'}{r.quantity} {r.unit}</td>
                    <td style={S.cell}>{r.petId ? petById[r.petId]?.name || '' : ''}</td>
                    <td style={S.cell}>{r.recordedBy || ''}</td><td style={S.cell}>{r.witness || ''}</td><td style={S.cell}>{r.note || ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Paper>
        </PrintPreview>
      )}
    </div>
  )
}

function EntryModal({ names, pets, onClose, onSaved }) {
  const { t } = usePrefs()
  const [f, setF] = useState({ drugName: '', unit: 'ml', kind: 'dispense', quantity: '', petId: '', batchNumber: '', supplier: '', witness: '', note: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  const known = names.find((n) => n.drugName === f.drugName)
  const opts = useMemo(() => pets.filter((p) => !p.archived).sort((a, b) => a.name.localeCompare(b.name)), [pets])

  async function save() {
    setBusy(true); setErr('')
    try {
      await api.post('/controlled-drugs', { ...f, unit: known?.unit || f.unit, petId: f.petId ? Number(f.petId) : null, quantity: String(f.quantity).replace(',', '.') })
      onSaved()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title="New register entry"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={busy || !f.drugName.trim() || !f.quantity || (f.kind === 'dispense' && !f.petId)}>Record</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Drug" required hint={known ? t('Balance: {n} {u}', { n: known.balance, u: known.unit }) : 'New drug — receive stock first'}>
          <Input value={f.drugName} onChange={(e) => set('drugName', e.target.value)} list="cd-names" placeholder="e.g. Ketamine 10%" />
        </Field>
        <datalist id="cd-names">{names.map((n) => <option key={n.drugName} value={n.drugName} />)}</datalist>
        <Field label="Entry">
          <Select value={f.kind} onChange={(e) => set('kind', e.target.value)}>
            {Object.entries(KINDS).map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}
          </Select>
        </Field>
        <Field label="Quantity" required hint={f.kind === 'adjust' ? 'Use a negative number to reduce the balance' : undefined}>
          <Input value={f.quantity} onChange={(e) => set('quantity', e.target.value)} inputMode="decimal" dir="ltr" />
        </Field>
        <Field label="Unit">
          <Select value={known?.unit || f.unit} disabled={!!known} onChange={(e) => set('unit', e.target.value)}>
            {['ml', 'mg', 'tablet', 'ampoule', 'vial', 'patch'].map((u) => <option key={u} value={u}>{t(u)}</option>)}
          </Select>
        </Field>
        {(f.kind === 'dispense' || f.kind === 'waste') && (
          <Field label="Patient" required={f.kind === 'dispense'} className="sm:col-span-2">
            <Select value={f.petId} onChange={(e) => set('petId', e.target.value)}>
              <option value="">{t('— Select patient —')}</option>
              {opts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
        )}
        {f.kind === 'receive' && <>
          <Field label="Batch"><Input value={f.batchNumber} onChange={(e) => set('batchNumber', e.target.value)} dir="ltr" /></Field>
          <Field label="Supplier"><Input value={f.supplier} onChange={(e) => set('supplier', e.target.value)} /></Field>
        </>}
        <Field label="Witness" hint={f.kind === 'waste' ? 'Required by most regulators for waste' : undefined}><Input value={f.witness} onChange={(e) => set('witness', e.target.value)} /></Field>
        <Field label="Note"><Textarea rows={1} value={f.note} onChange={(e) => set('note', e.target.value)} dir="auto" /></Field>
      </div>
      {err && <Notice tone="error" className="mt-3">{err}</Notice>}
    </Modal>
  )
}
