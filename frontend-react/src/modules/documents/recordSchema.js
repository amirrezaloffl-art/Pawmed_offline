// Resolve the form schema behind a stored record so documents can print it with
// the same labels the editor shows.
import { DEPARTMENTS } from '../departments/schemas.js'
import { LABORATORY } from '../departments/labSchemas.js'
import { TOOTH_STATUS } from '../departments/DentalChart.jsx'
import { regionLabel } from '../departments/BodyMap.jsx'

/** Department record ("surgery", "dental", "radiology:xray") → { title, schema }. */
export function deptSchema(department) {
  const [dept, modality] = String(department || '').split(':')
  const cfg = DEPARTMENTS[dept]
  if (!cfg) return { title: dept || 'Record', schema: { sections: [] } }
  if (cfg.modalities) {
    const m = cfg.modalities.find((x) => x.id === modality) || cfg.modalities[0]
    return { title: `${cfg.title} — ${m.label}`, schema: m.schema }
  }
  return { title: cfg.title, schema: cfg.schema }
}

/** Lab result test type ("blood", "urinalysis", …) → { title, schema }. */
export function labSchema(testType) {
  const m = LABORATORY.modalities.find((x) => x.id === testType)
  return m ? { title: m.label, schema: m.schema } : { title: testType || 'Lab test', schema: { sections: [] } }
}

const filled = (v) => v != null && v !== '' && !(Array.isArray(v) && v.length === 0)

/**
 * Flatten a record's data into printable blocks, skipping empty fields:
 * [{ kind:'fields', title, rows:[{label, value, ref}] } | { kind:'text', label, value } | { kind:'items', title, items }]
 */
export function recordBlocks(schema, data = {}) {
  const out = []
  for (const sec of schema?.sections || []) {
    if (sec.type === 'items') {
      const items = (data[sec.key] || []).filter((l) => l && l.name)
      if (items.length) out.push({ kind: 'items', title: sec.label, items })
    } else if (sec.type === 'areas') {
      for (const a of sec.items) if (filled(data[a.k])) out.push({ kind: 'text', label: a.label, value: data[a.k] })
    } else if (sec.type === 'dentalchart') {
      const teeth = Object.entries(data[sec.key] || {}).sort(([a], [b]) => Number(a) - Number(b))
      if (teeth.length) {
        const byStatus = {}
        for (const [n, st] of teeth) (byStatus[st] = byStatus[st] || []).push(n)
        out.push({ kind: 'fields', title: sec.title, rows: Object.entries(byStatus).map(([st, ns]) => ({ label: TOOTH_STATUS[st]?.label || st, value: ns.join(', ') })) })
      }
    } else if (sec.type === 'bodymap') {
      const regions = data[sec.key] || []
      if (regions.length) out.push({ kind: 'text', label: sec.title, value: regions.map(regionLabel).join(' · ') })
    } else if (sec.type === 'antibiogram') {
      const rows = sec.items.filter((ab) => filled(data[ab.k])).map((ab) => ({ label: ab.label, value: data[ab.k] }))
      if (rows.length) out.push({ kind: 'fields', title: sec.title || 'Antibiogram', rows })
    } else {
      const rows = (sec.items || []).filter((f) => filled(data[f.k]))
        .map((f) => ({ label: f.label, value: data[f.k], ref: f.date ? undefined : f.ref, date: !!f.date }))
      if (rows.length) out.push({ kind: 'fields', title: sec.title, rows })
    }
  }
  return out
}
