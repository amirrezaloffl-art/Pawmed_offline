import { Suspense, lazy } from 'react'
import { Link, Route, Routes } from 'react-router-dom'
import { AppShell } from './shell/AppShell.jsx'
import { TourProvider } from './lib/tour.jsx'
import { Spinner } from './components/Feedback.jsx'
import { usePrefs } from './lib/prefs.jsx'
import Dashboard from './modules/dashboard/Dashboard.jsx'
import DeptRecord from './modules/departments/DeptRecord.jsx'
import { SURGERY, RADIOLOGY, DENTAL } from './modules/departments/schemas.js'
import { LABORATORY } from './modules/departments/labSchemas.js'

const PatientsList = lazy(() => import('./modules/patients/PatientsList.jsx'))
const PatientProfile = lazy(() => import('./modules/patients/PatientProfile.jsx'))
const AppointmentsList = lazy(() => import('./modules/appointments/AppointmentsList.jsx'))
const InternalMedicine = lazy(() => import('./modules/departments/InternalMedicine.jsx'))
const BillingList = lazy(() => import('./modules/billing/BillingList.jsx'))
const InventoryList = lazy(() => import('./modules/inventory/InventoryList.jsx'))
const Reports = lazy(() => import('./modules/reports/Reports.jsx'))
const Settings = lazy(() => import('./modules/settings/Settings.jsx'))
const PetShop = lazy(() => import('./modules/petshop/PetShop.jsx'))
const ActivityLog = lazy(() => import('./modules/activity/ActivityLog.jsx'))
const Trash = lazy(() => import('./modules/trash/Trash.jsx'))
const UsersList = lazy(() => import('./modules/users/UsersList.jsx'))
const Reminders = lazy(() => import('./modules/reminders/Reminders.jsx'))
const Ward = lazy(() => import('./modules/hospital/Ward.jsx'))
const AdmissionDetail = lazy(() => import('./modules/hospital/AdmissionDetail.jsx'))
const Templates = lazy(() => import('./modules/templates/Templates.jsx'))
const ControlledDrugs = lazy(() => import('./modules/controlled/ControlledDrugs.jsx'))
const Purchasing = lazy(() => import('./modules/purchasing/Purchasing.jsx'))
const CashDesk = lazy(() => import('./modules/cashdesk/CashDesk.jsx'))

const Surgery = () => <DeptRecord config={SURGERY} />
const Radiology = () => <DeptRecord config={RADIOLOGY} />
const Dental = () => <DeptRecord config={DENTAL} />
const Laboratory = () => <DeptRecord config={LABORATORY} />

function NotFound() {
  const { t } = usePrefs()
  return (
    <div className="glass mx-auto mt-16 max-w-md p-8 text-center">
      <div className="text-section font-semibold text-ink-900">{t('This page doesn’t exist.')}</div>
      <Link to="/" className="mt-3 inline-block font-medium text-action-ink hover:underline">{t('Back to dashboard')}</Link>
    </div>
  )
}

export default function App() {
  return (
    <TourProvider>
    <AppShell>
      <Suspense fallback={<Spinner />}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/patients" element={<PatientsList />} />
          <Route path="/patients/:id" element={<PatientProfile />} />
          <Route path="/appointments" element={<AppointmentsList />} />
          <Route path="/departments/internal" element={<InternalMedicine />} />
          <Route path="/departments/surgery" element={<Surgery />} />
          <Route path="/departments/radiology" element={<Radiology />} />
          <Route path="/departments/laboratory" element={<Laboratory />} />
          <Route path="/departments/dental" element={<Dental />} />
          <Route path="/departments/pet-shop" element={<PetShop />} />
          <Route path="/billing" element={<BillingList />} />
          <Route path="/inventory" element={<InventoryList />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/activity" element={<ActivityLog />} />
          <Route path="/trash" element={<Trash />} />
          <Route path="/reminders" element={<Reminders />} />
          <Route path="/hospital" element={<Ward />} />
          <Route path="/hospital/:id" element={<AdmissionDetail />} />
          <Route path="/templates" element={<Templates />} />
          <Route path="/controlled-drugs" element={<ControlledDrugs />} />
          <Route path="/purchasing" element={<Purchasing />} />
          <Route path="/cash-desk" element={<CashDesk />} />
          <Route path="/users" element={<UsersList />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </AppShell>
    </TourProvider>
  )
}
