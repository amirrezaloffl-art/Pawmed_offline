// Laboratory — 9 tabs, each its own schema + dated history in /lab-results
// (test_type = tab id). Medical field labels stay in English.

const billing = () => ([
  { type: 'items', key: 'services', label: 'Services performed', source: 'services' },
  { type: 'items', key: 'consumables', label: 'Consumables used', source: 'inventory' },
])
const f = (k, label, ref) => ({ k, label, ref })

export const LABORATORY = {
  department: 'lab', store: 'lab', title: 'Laboratory', subtitle: 'Lab tests, results and reports',
  modalities: [
    { id: 'patient', label: 'Patient information', schema: { sections: [
      { type: 'fields', title: 'Visit', items: [
        f('doctor', 'Doctor'), f('temperature', 'Temperature', '°C'), f('weight', 'Weight', 'kg'),
      ] },
      { type: 'areas', items: [{ k: 'forward_description', label: 'Forward description', rows: 3 }] },
      ...billing(),
    ] } },

    { id: 'blood', label: 'Blood test', schema: { sections: [
      { type: 'fields', title: 'Biochemistry', items: [
        f('albumin', 'Albumin', '2.4-3.2 g/dl'), f('globulin', 'Globulin', '2.4-4.4 g/dl'), f('total_protein', 'Total protein', '5.0-7.2'),
        f('ast_got', 'AST/GOT', '20-66 IU/L'), f('alt_gpt', 'ALt/GPT', '10-109 IU/L'), f('alp', 'ALP', '10-140 IU/L'),
        f('glucose', 'Glucose', '70-119 mg/dl'), f('triglycerides', 'Triglycerides', '30-150 mg/dl'), f('cholesterol', 'Cholesterol', '135-275 mg/dl'),
        f('total_bilirubin', 'Total bilirubin', '0.1-0.5 mg/dl'), f('direct_bilirubin', 'Direct bilirubin', '0.06-0.12 mg/dl'), f('ck', 'CK', '52-368 u/l'),
        f('ca', 'Ca', '9.1-11.7 g/dl'), f('mg', 'Mg', '1.8-2.4 mg/dl'), f('na', 'Na'), f('cl', 'Cl'), f('k', 'K'), f('p', 'P', '1.8-5.3 mg/dl'),
        f('fe', 'Fe', '94-122'), f('lipase', 'Lipase', '20-350 IU/L'), f('amylase', 'Amylase', '185-800 IU/L'), f('uric_acid', 'Uric acid'),
        f('urea', 'Urea', '15-45 mg/dl'), f('bun', 'BUN', '10-35 mg/dl'), f('scr', 'SCr', '0.5-1.5 mg/dl'), f('fibrinogen', 'Fibrinogen', '200-400 mg/dl'),
        f('tibc', 'TIBC'), f('ggt', 'GGT', '0-15'), f('ldh', 'LDH', '20-60 mg/dl'), f('lactate', 'Lactate'),
      ] },
      { type: 'fields', title: 'Hematology / CBC', items: [
        f('wbc', 'WBC', '5.00-17.0 10^3/µl'), f('lym', 'Lym', '12-30.0%'), f('mono', 'Mono', '3-10'), f('neut', 'Neut'),
        f('eos', 'EOS', '2-10%'), f('seg', 'Seg', '62-87%'), f('band', 'Band', '0-3%'), f('baso', 'Baso'), f('other_cells', 'Other cells'),
        f('hct', 'HCT', '35-55%'), f('rbc', 'RBC', '5.5-8.5 10^6/µl'), f('hb', 'Hb', '12.0-18.0 g/dl'), f('mcv', 'MCV', '60-77 fl'),
        f('mch', 'MCH', '19.5-26 pg'), f('mchc', 'MCHC', '31-37.5 g/dl'), f('rdw', 'RDW'), f('nrbc', 'NRBC'), f('plt', 'PLT', '150-550 10^3/µl'), f('blood_parasite', 'Blood parasite'),
      ] },
      { type: 'areas', items: [{ k: 'note', label: 'Note' }, { k: 'report', label: 'Report' }, { k: 'interpretation', label: 'Interpretation' }] },
    ] } },

    { id: 'urinalysis', label: 'Urinalysis', schema: { sections: [
      { type: 'fields', items: [
        f('color', 'Color'), f('appearance', 'Appearance'), f('glucose', 'Glucose'), f('bilirubin', 'Bilirubin'), f('ketones', 'Ketones'),
        f('spg', 'SPG'), f('blood', 'Blood'), f('ph', 'PH'), f('protein', 'Protein'), f('wbc', 'WBC'),
      ] },
      { type: 'areas', items: [
        { k: 'crystals_casts', label: 'Crystals and casts' }, { k: 'sedimentation_cytology', label: 'Urine sedimentation cytology' },
        { k: 'other_tests', label: 'Other tests' }, { k: 'interpretation', label: 'Interpretation' },
      ] },
    ] } },

    { id: 'other', label: 'Other test', schema: { sections: [
      { type: 'areas', items: [
        { k: 'fecal_exam', label: 'Fecal exam' }, { k: 'smear_result', label: 'Smear result' }, { k: 'fungal_exam', label: 'Fungal exam and culture' },
        { k: 'microbiologic_exam', label: 'Microbiologic exam and culture' }, { k: 'parasitic_exam', label: 'Parasitic exam' }, { k: 'pathologic_exam', label: 'Pathologic exam' },
      ] },
    ] } },

    { id: 'fluid', label: 'Fluid analysis', schema: { sections: [
      { type: 'fields', items: [
        f('color', 'Color'), f('appearance', 'Appearance'), f('glucose', 'Glucose'), f('bilirubin', 'Bilirubin'), f('ketones', 'Ketones'),
        f('spg', 'SPG'), f('blood', 'Blood'), f('ph', 'PH'), f('protein', 'Protein'), f('albumin', 'Albumin'), f('wbc', 'WBC'),
        f('tncc', 'TNCC'), f('electrolyte', 'Electrolyte'), f('rivalta', 'Rivalta'),
      ] },
      { type: 'areas', items: [{ k: 'finding', label: 'Finding' }, { k: 'comment', label: 'Comment' }, { k: 'interpretation', label: 'Interpretation' }] },
    ] } },

    { id: 'culture', label: 'Culture & antibiogram', schema: { sections: [
      { type: 'areas', title: 'Bacterial / fungal culture', items: [{ k: 'aerobic', label: 'Aerobic' }, { k: 'anaerobic', label: 'Anaerobic' }] },
      { type: 'antibiogram', title: 'Antibiogram', items: [
        { k: 'tetracycline', label: 'Tetracycline (30)' }, { k: 'trimethoprim_sulfa', label: 'Trimethoprim + Sulfa' }, { k: 'flumequine', label: 'Flumequine (30)' },
        { k: 'lincospectin', label: 'Lincospectin (5)' }, { k: 'enrofloxacin', label: 'Enrofloxacin (5)' }, { k: 'erythromycin', label: 'Erythromycin (15)' },
        { k: 'nitrofurantoin', label: 'Nitrofurantoin (300)' }, { k: 'colistin', label: 'Colistin (10)' }, { k: 'norfloxacin', label: 'Norfloxacin (10)' },
        { k: 'gentamicin', label: 'Gentamicin (10)' }, { k: 'furazolidone', label: 'Furazolidone (100)' }, { k: 'chloramphenicol', label: 'Chloramphenicol (30)' },
        { k: 'florfenicol', label: 'Florfenicol (30)' }, { k: 'ampicilin', label: 'Ampicilin (10)' }, { k: 'ceftiofur', label: 'Ceftiofur (30)' },
        { k: 'difloxacin', label: 'Difloxacin (10)' }, { k: 'cephalothin', label: 'Cephalothin (30)' }, { k: 'kanamycin', label: 'Kanamycin (30)' },
        { k: 'neomycin', label: 'Neomycin (30)' }, { k: 'streptomycin', label: 'Streptomycin (10)' }, { k: 'ciprofloxacin', label: 'Ciprofloxacin (5)' },
      ] },
      { type: 'areas', items: [{ k: 'comments', label: 'Comments' }] },
    ] } },

    { id: 'hormone', label: 'Hormone result', schema: { sections: [
      { type: 'fields', title: 'Hormones', items: [
        f('t3', 'T3', '0.8-1.8 ng/dl'), f('canine_t4', 'Canine T4', '13-40 ng/ml'), f('t4', 'T4', '0.6-3.6 micg/dl'), f('tsh', 'TSH', '2.7-7.9 ng/ml'),
        f('cortisol', 'Cortisol', '0.96-6.87 micg/dl'), f('estrogen', 'Estrogen'), f('progesterone', 'Progesterone'), f('testosterone', 'Testosterone'),
        f('pth', 'PTH'), f('amh', 'AMH'), f('ldh', 'LDH'),
      ] },
      { type: 'fields', title: 'LDDS test', items: [
        f('cortisol_t0', 'Cortisol (T=0)', 'mg/dl'), f('cortisol_t4', 'Cortisol (T=4)', 'mg/dl'), f('cortisol_t8', 'Cortisol (T=8)', 'mg/dl'), f('ucortisol_creatinine', 'Ucortisol / creatinine'),
      ] },
      { type: 'areas', items: [
        { k: 'stimulating_test', label: 'Stimulating test' }, { k: 'hormonal_tests', label: 'Hormonal tests' },
        { k: 'interpretation', label: 'Interpretation' }, { k: 'comments', label: 'Comments' },
      ] },
    ] } },

    { id: 'biopsy', label: 'Biopsy & necropsy', schema: { sections: [
      { type: 'fields', items: [f('subject_of_exam', 'Subject of exam'), f('route_of_delivery', 'Route of delivery'), f('description', 'Description')] },
      { type: 'areas', items: [{ k: 'forensic_finding', label: 'Crime scene / forensic finding', rows: 2 }] },
      { type: 'fields', title: 'Examination findings', items: [
        f('external_exam', 'External exam'), f('rigor', 'Rigor'), f('weight', 'Weight'), f('bcs', 'Bcs'), f('coat_condition', 'Coat condition'),
        f('ectoparasites', 'Ectoparasites'), f('decomposition', 'Decomposition'), f('lividity', 'Lividity'), f('entomological_evidence', 'Entomological evidence'),
        f('medical_surgical_intervention', 'Medical / surgical intervention'), f('radiographic_interpretation', 'Radiographic interpretation'),
      ] },
      { type: 'fields', title: 'Internal exam', items: [
        f('head', 'Head'), f('thoracic_cavity', 'Thoracic cavity'), f('abdominal_cavity', 'Abdominal cavity'),
        f('neck', 'Neck'), f('central_nervous_system', 'Central nervous system'), f('respiratory_tract', 'Respiratory tract'),
      ] },
    ] } },

    { id: 'pcr', label: 'PCR', schema: { sections: [
      { type: 'fields', items: [f('sample', 'Sample')] },
      { type: 'areas', items: [{ k: 'result', label: 'Result' }, { k: 'note', label: 'Note' }, { k: 'report', label: 'Report' }] },
    ] } },
  ],
}
