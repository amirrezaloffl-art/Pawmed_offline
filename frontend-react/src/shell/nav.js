import {
  LayoutDashboard, Calendar, Stethoscope, Scissors, Scan, FlaskConical,
  ShoppingBag, Receipt, Boxes, BarChart3, History, Trash2, Users, BellRing, BedDouble, Lock, FileStack, Wallet, ShoppingCart,
} from 'lucide-react'
import { PawIcon, ToothIcon } from '../components/icons.jsx'

// Grouped navigation. The icon rail renders groups with hairline separators;
// the command palette flattens them. Settings lives in the top bar (gear).
export const NAV = [
  {
    group: 'Main',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true, group: 'Main' },
      { to: '/patients', label: 'Patients', icon: PawIcon, group: 'Main' },
      { to: '/appointments', label: 'Appointments', icon: Calendar, group: 'Main' },
      { to: '/reminders', label: 'Reminders', icon: BellRing, group: 'Main' },
    ],
  },
  {
    group: 'Departments',
    items: [
      { to: '/hospital', label: 'Hospital', icon: BedDouble, group: 'Departments' },
      { to: '/departments/internal', label: 'Internal', icon: Stethoscope, group: 'Departments' },
      { to: '/departments/surgery', label: 'Surgery', icon: Scissors, group: 'Departments' },
      { to: '/departments/radiology', label: 'Radiology', icon: Scan, group: 'Departments' },
      { to: '/departments/laboratory', label: 'Laboratory', icon: FlaskConical, group: 'Departments' },
      { to: '/departments/dental', label: 'Dental', icon: ToothIcon, group: 'Departments' },
      { to: '/departments/pet-shop', label: 'Pet shop', icon: ShoppingBag, group: 'Departments' },
    ],
  },
  {
    group: 'Clinic',
    items: [
      { to: '/billing', label: 'Billing', icon: Receipt, group: 'Clinic' },
      { to: '/cash-desk', label: 'Cash desk', icon: Wallet, group: 'Clinic' },
      { to: '/inventory', label: 'Inventory', icon: Boxes, group: 'Clinic' },
      { to: '/purchasing', label: 'Purchasing', icon: ShoppingCart, group: 'Clinic' },
      { to: '/controlled-drugs', label: 'Controlled drugs', icon: Lock, group: 'Clinic' },
      { to: '/templates', label: 'Templates', icon: FileStack, group: 'Clinic' },
      { to: '/reports', label: 'Reports', icon: BarChart3, group: 'Clinic' },
      { to: '/activity', label: 'Activity log', icon: History, group: 'Clinic' },
      { to: '/trash', label: 'Trash', icon: Trash2, group: 'Clinic' },
      { to: '/users', label: 'Team', icon: Users, group: 'Clinic', adminOnly: true },
    ],
  },
]
