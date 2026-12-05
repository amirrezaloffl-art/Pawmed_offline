import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api } from './api.js'

// The signed-in user (role, display name). Loaded from /auth/me once authed.
const UserCtx = createContext(null)

export function CurrentUserProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    try {
      const u = await api.get('/auth/me')
      setUser(u)
    } catch {
      setUser(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { reload() }, [reload])

  const role = user?.role || null
  const value = {
    user,
    loading,
    role,
    isAdmin: role === 'admin',
    displayName: user?.displayName || user?.username || '',
    can: (action) => can(role, action),
    reload,
    setUser,
  }
  return <UserCtx.Provider value={value}>{children}</UserCtx.Provider>
}

// What each role may do. Admin can do everything. Actions not granted to any
// non-admin role (manage_users, manage_settings, backup, purge) are admin-only.
const PERMISSIONS = {
  admin: '*',
  vet: ['edit_patients', 'edit_clinical', 'edit_billing', 'edit_inventory', 'edit_petshop'],
  nurse: ['edit_patients', 'edit_clinical', 'edit_inventory'],
  receptionist: ['edit_patients', 'edit_billing', 'edit_petshop'],
}
export function can(role, action) {
  const p = PERMISSIONS[role]
  if (p === '*') return true
  return Array.isArray(p) && p.includes(action)
}

export const useCurrentUser = () => useContext(UserCtx) || { user: null, loading: false, role: null, isAdmin: false, displayName: '', can: () => false, reload: () => {}, setUser: () => {} }

export const ROLES = ['admin', 'vet', 'nurse', 'receptionist']
export const ROLE_LABEL = { admin: 'Admin', vet: 'Veterinarian', nurse: 'Nurse', receptionist: 'Receptionist' }
