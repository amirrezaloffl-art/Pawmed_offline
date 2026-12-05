// Section 1 — dashboard + app shell. Persian for these lives in lib/i18n.js.
export const tours = {
  dashboard: {
    title: 'Getting started',
    steps: [
      {
        title: 'Welcome to PawMed',
        body: 'This short tour shows you around. You can skip it at any time, and replay it later from the graduation-cap button at the top of the screen.',
      },
      {
        target: 'nav', alt: 'menu',
        title: 'Main menu',
        body: 'Every part of the clinic is here: patients, appointments and reminders at the top, then the departments (hospital, surgery, lab…), then billing, stock and reports.',
      },
      {
        target: 'search',
        title: 'Search everything',
        body: 'Find a patient, owner or invoice, or jump to any page. Shortcut: Ctrl + K.',
      },
      {
        target: 'prefs', alt: 'menu',
        title: 'Language and calendar',
        body: 'Switch between English and Persian, and between solar (Jalali) and Gregorian dates. Your choice is remembered on this computer.',
      },
      {
        target: 'theme',
        title: 'Light or dark',
        body: 'Pick the look that is easier on your eyes.',
      },
      {
        target: 'settings',
        title: 'Settings',
        body: 'Clinic details, users and their roles, backups, branches and online sync with the website.',
      },
      {
        target: 'tour',
        title: 'Help on every page',
        body: 'Each page has its own short tutorial. Press this button whenever you want to see the current page’s tutorial again.',
      },
      {
        target: 'page-actions',
        title: 'Quick actions',
        body: 'Register a new patient or book an appointment straight from the dashboard.',
      },
      {
        target: 'dash-metrics',
        title: 'Today at a glance',
        body: 'Active patients, today’s appointments, money still owed and the number of stock items.',
      },
      {
        target: 'dash-schedule',
        title: 'Today’s schedule',
        body: 'Appointments booked for today, in time order. Open one to see the patient or start the visit.',
      },
      {
        target: 'dash-inventory',
        title: 'Inventory alerts',
        body: 'Items that are running low or will expire soon, so you can reorder in time.',
      },
      {
        target: 'dash-vaccines',
        title: 'Vaccinations due',
        body: 'Patients whose vaccinations are due in the next 30 days — a good list for reminder calls.',
      },
      {
        title: 'You’re ready',
        body: 'That’s the dashboard. Other pages show their own tutorial the first time you open them.',
      },
    ],
  },
}

export const routes = [
  [/^\/$/, 'dashboard'],
]
