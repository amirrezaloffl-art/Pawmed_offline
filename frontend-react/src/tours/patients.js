// Section 2 — patients list, add-patient form, patient profile. Persian lives in lib/i18n.js.
export const tours = {
  patients: {
    title: 'Patients',
    steps: [
      {
        title: 'Your patient list',
        body: 'Every animal registered at the clinic, with its owner. This is where most visits start.',
      },
      {
        target: 'page-actions',
        title: 'Add a patient',
        body: 'Register a new animal. You can pick an owner who is already registered or add a new owner in the same form.',
      },
      {
        target: 'patients-search',
        title: 'Find a patient quickly',
        body: 'Type part of the pet’s name, the owner’s name, a phone number or a file number. The list filters as you type.',
      },
      {
        target: 'patients-table',
        title: 'Open a patient',
        body: 'Click a patient to open their profile. Sort the list by name, age, weight and more with the column headings (or the Sort by menu on a phone).',
      },
    ],
  },

  'patient-form': {
    title: 'Add a patient',
    steps: [
      {
        target: 'form-owner',
        title: 'Owner first',
        body: 'Choose “Existing” to pick an owner who is already registered, or “New” to type a new owner’s name and phone. Each owner gets a file number automatically.',
      },
      {
        target: 'form-patient',
        title: 'The animal',
        body: 'Only the name is required. Species, breed, sex, age or birth date, weight and microchip can be filled in now or later from the profile.',
      },
      {
        target: 'modal-footer',
        title: 'Save',
        body: 'Press Add patient to save. You go straight to the new patient’s profile.',
      },
    ],
  },

  'patient-profile': {
    title: 'Patient profile',
    steps: [
      {
        title: 'Everything about one patient',
        body: 'This page brings together the animal’s details, its owner, health history, documents and files.',
      },
      {
        target: 'page-actions',
        title: 'Message, history and edit',
        body: 'Send the owner a message, see who changed this patient’s details and when, or edit the details.',
      },
      {
        target: 'patient-alerts',
        title: 'Alerts',
        body: 'Warnings everyone should see before treating this animal — allergies, aggressive behaviour, special care. Add or remove them here.',
      },
      {
        target: 'profile-patient',
        title: 'Patient details',
        body: 'Sex, age, weight, microchip, appearance, allergies and earlier conditions.',
      },
      {
        target: 'profile-owner',
        title: 'Owner',
        body: 'Who the animal belongs to, with the file number and contact details.',
      },
      {
        target: 'profile-health',
        title: 'Weight and vaccinations',
        body: 'The weight trend over time, and the vaccinations given and coming up. Add a vaccination from here.',
      },
      {
        target: 'profile-files',
        title: 'Documents and files',
        body: 'Print ready-made documents (certificates, consent forms…) and keep files such as X-rays, lab reports or photos with the patient.',
      },
      {
        target: 'profile-records',
        title: 'Open a record',
        body: 'Start a record for this patient in a department — internal medicine, surgery, radiology, laboratory or dental.',
      },
    ],
  },
}

export const routes = [
  [/^\/patients\/?$/, 'patients'],
  [/^\/patients\/[^/]+$/, 'patient-profile'],
]
