import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, branchStore } from './api.js'
import { useCurrentUser } from './user.jsx'
import { usePrefs } from './prefs.jsx'
import { SegmentedControl } from '../components/Field.jsx'

// The device's working branch. Sent on every request (X-Branch) so new
// appointments, invoices, payments and stays are stamped with it, and the cash
// desk counts this branch's till. All branch UI stays hidden with ≤ 1 branch.
const BranchCtx = createContext(null)

export function BranchProvider({ children }) {
  const { user } = useCurrentUser()
  const [branches, setBranches] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [current, setCurrentState] = useState(() => branchStore.get())

  const reload = useCallback(() => api.get('/branches').then((r) => { setBranches(r || []); setLoaded(true) }).catch(() => {}), [])
  useEffect(() => { reload() }, [reload])

  const active = useMemo(() => branches.filter((b) => b.active), [branches])
  // Pick a sensible working branch: the stored one if still active, else the user's home branch, else the first.
  useEffect(() => {
    if (!loaded) return // don't discard the stored choice before the list arrives
    if (!active.length) { if (current) { branchStore.set(''); setCurrentState('') } return }
    if (active.some((b) => String(b.id) === String(current))) return
    const home = user?.branchId && active.find((b) => b.id === user.branchId)
    const pick = String((home || active[0]).id)
    branchStore.set(pick); setCurrentState(pick)
  }, [loaded, active, user?.branchId]) // eslint-disable-line react-hooks/exhaustive-deps

  const setCurrent = useCallback((id) => { branchStore.set(String(id)); setCurrentState(String(id)) }, [])
  const value = useMemo(() => ({
    branches, active, current, setCurrent, reload,
    multi: active.length > 1,
    name: (id) => branches.find((b) => String(b.id) === String(id))?.name || '',
    currentName: branches.find((b) => String(b.id) === String(current))?.name || '',
  }), [branches, active, current, setCurrent, reload])
  return <BranchCtx.Provider value={value}>{children}</BranchCtx.Provider>
}

export const useBranches = () => useContext(BranchCtx) || { branches: [], active: [], current: '', setCurrent: () => {}, reload: () => {}, multi: false, name: () => '', currentName: '' }

/**
 * List scoping for branched records: "This branch" (default) or "All branches".
 * Returns { inScope(row), control, scope } — control is null for single-branch clinics.
 * Rows without a branch (recorded before branches existed) show everywhere.
 */
export function useBranchScope(label = 'Branch') {
  const { multi, current } = useBranches()
  const [scope, setScope] = useState('mine')
  const inScope = useCallback((r) => !multi || scope === 'all' || r.branchId == null || String(r.branchId) === String(current), [multi, scope, current])
  const control = multi ? (
    <SegmentedControl size="sm" value={scope} onChange={setScope} label={label}
      items={[{ value: 'mine', label: 'This branch' }, { value: 'all', label: 'All branches' }]} />
  ) : null
  return { inScope, control, scope: multi ? scope : 'all' }
}

/** Small "Branch" badge for rows when viewing all branches. */
export function BranchTag({ id }) {
  const { multi, name } = useBranches()
  const { t } = usePrefs()
  if (!multi || !id) return null
  return <span className="ms-1.5 rounded-full bg-sunken px-1.5 py-0.5 text-micro text-ink-450" title={t('Branch')}>{name(id)}</span>
}
