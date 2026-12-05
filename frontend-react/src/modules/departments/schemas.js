// Department record schemas. Section types: 'fields' | 'areas' | 'items'.
// fields item: { k, label, ref?, options? }   areas item: { k, label, rows? }
// items section: { type:'items', key, label, source:'services'|'inventory' }
// Clinical field labels stay in English (matches the vanilla app + Lab panels).

const billing = () => ([
  { type: 'items', key: 'services', label: 'Services performed', source: 'services' },
  { type: 'items', key: 'consumables', label: 'Consumables used', source: 'inventory' },
])
const report = () => ([
  { k: 'techniques', label: 'Techniques', rows: 3 },
  { k: 'finding', label: 'Finding', rows: 4 },
  { k: 'interpretation', label: 'Interpretation', rows: 4 },
  { k: 'comment', label: 'Comment', rows: 3 },
])

export const SURGERY = {
  department: 'surgery', title: 'Surgery', subtitle: 'Surgical procedures, operation notes and post-op care',
  schema: {
    sections: [
      { type: 'fields', title: 'Vitals & scheduling', items: [
        { k: 'weight', label: 'Weight', ref: 'kg' },
        { k: 'temperature', label: 'Temperature', ref: '°C' },
        { k: 'follow_up_until', label: 'Follow up until', date: true },
        { k: 'next_date', label: 'Next date', date: true },
      ] },
      { type: 'areas', items: [
        { k: 'history', label: 'History' },
        { k: 'clinical_finding', label: 'Clinical finding' },
        { k: 'surgery_description', label: 'Surgery description', rows: 6 },
        { k: 'result', label: 'Result' },
        { k: 'note', label: 'Note' },
        { k: 'prescription', label: 'Prescription' },
        { k: 'reason', label: 'Reason' },
      ] },
      ...billing(),
    ],
  },
}

export const DENTAL = {
  department: 'dental', title: 'Dental', subtitle: 'Dental exams, charting and treatments',
  schema: {
    sections: [
      { type: 'fields', title: 'Oral exam', items: [
        { k: 'chief_complaint', label: 'Chief complaint' },
        { k: 'operator', label: 'Operator / dentist' },
        { k: 'periodontal_grade', label: 'Periodontal grade', options: ['0 — Normal', '1 — Gingivitis', '2 — Early perio', '3 — Moderate perio', '4 — Advanced perio'] },
        { k: 'calculus_index', label: 'Calculus', options: ['None', 'Mild', 'Moderate', 'Heavy'] },
        { k: 'gingivitis_index', label: 'Gingivitis', options: ['None', 'Mild', 'Moderate', 'Severe'] },
        { k: 'malocclusion', label: 'Malocclusion', options: ['None', 'Class I', 'Class II', 'Class III', 'Class IV'] },
      ] },
      { type: 'dentalchart', key: 'dental_chart', title: 'Dental chart' },
      { type: 'areas', items: [
        { k: 'teeth_affected', label: 'Teeth affected / lesion location', rows: 2 },
        { k: 'oral_findings', label: 'Oral exam findings', rows: 4 },
        { k: 'procedure', label: 'Procedure performed', rows: 4 },
      ] },
      { type: 'fields', title: 'Procedure details', items: [
        { k: 'teeth_extracted', label: 'Teeth extracted' },
        { k: 'anaesthesia', label: 'Anaesthesia' },
        { k: 'next_visit', label: 'Next visit', date: true },
      ] },
      { type: 'areas', items: [
        { k: 'radiographic_findings', label: 'Dental radiographic findings', rows: 3 },
        { k: 'treatment', label: 'Treatment / home care', rows: 3 },
      ] },
      ...billing(),
    ],
  },
}

export const RADIOLOGY = {
  department: 'radiology', title: 'Radiology', subtitle: 'Imaging — X-ray, ultrasound, echo, MRI & CT',
  modalities: [
    { id: 'xray', label: 'Radiology', schema: { sections: [
      { type: 'fields', title: 'Region & films', items: [
        { k: 'region', label: 'Region / view' },
        { k: 'location', label: 'Lesion location' },
        { k: 'film_18_24', label: '18×24' }, { k: 'film_24_30', label: '24×30' },
        { k: 'film_30_40', label: '30×40' }, { k: 'film_38_45', label: '38×45' },
        { k: 'mammograms', label: 'Mammograms' },
      ] },
      { type: 'bodymap', key: 'body_regions', title: 'Body map' },
      { type: 'areas', items: report() }, ...billing(),
    ] } },
    { id: 'ultrasound', label: 'Ultra sonography', schema: { sections: [
      { type: 'fields', title: 'Study', items: [{ k: 'region', label: 'Region / organ' }, { k: 'location', label: 'Lesion location' }] },
      { type: 'bodymap', key: 'body_regions', title: 'Body map' },
      { type: 'areas', items: report() }, ...billing(),
    ] } },
    { id: 'echo', label: 'Echocardiography', schema: { sections: [
      { type: 'fields', title: 'Chambers & valves', items: [
        { k: 'left_ventricle', label: 'Left ventricle' }, { k: 'right_ventricle', label: 'Right ventricle' },
        { k: 'left_atrium', label: 'Left atrium' }, { k: 'right_atrium', label: 'Right atrium' },
        { k: 'mitral_valve', label: 'Mitral valve' }, { k: 'aortic_valve', label: 'Aortic valve' },
        { k: 'pulmonic_valve', label: 'Pulmonic valve' }, { k: 'tricuspid_valve', label: 'Tricuspid valve' },
        { k: 'aorta', label: 'Aorta' }, { k: 'precardium', label: 'Precardium' },
        { k: 'pressures', label: 'Pressures' }, { k: 'ao_la', label: 'Ao/LA' },
      ] },
      { type: 'fields', title: 'Measurements', items: [
        { k: 'ef', label: 'EF', ref: '%' }, { k: 'fs', label: 'FS', ref: '%' },
        { k: 'ivsd', label: 'IVSd' }, { k: 'ivss', label: 'IVSs' },
        { k: 'lvidd', label: 'LVIDd' }, { k: 'lvids', label: 'LVIDs' },
        { k: 'lvpwd', label: 'LVPWd' }, { k: 'lvpws', label: 'LVPWs' },
      ] },
      { type: 'areas', items: report() }, ...billing(),
    ] } },
    { id: 'mri_ct', label: 'MRI & CT scan', schema: { sections: [
      { type: 'fields', title: 'Study', items: [
        { k: 'modality', label: 'Modality', options: ['MRI', 'CT'] },
        { k: 'region', label: 'Region' }, { k: 'location', label: 'Lesion location' },
        { k: 'contrast', label: 'Contrast', options: ['None', 'IV contrast', 'Oral', 'Other'] },
      ] },
      { type: 'areas', items: report() }, ...billing(),
    ] } },
  ],
}

export const DEPARTMENTS = { surgery: SURGERY, dental: DENTAL, radiology: RADIOLOGY }
