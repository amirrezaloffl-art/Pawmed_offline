import { createContext, useContext, useEffect, useState } from 'react'

// Pages declare their breadcrumb trail; the top bar renders it.
const CrumbCtx = createContext({ crumbs: [], setCrumbs: () => {} })

export function CrumbProvider({ children }) {
  const [crumbs, setCrumbs] = useState([])
  return <CrumbCtx.Provider value={{ crumbs, setCrumbs }}>{children}</CrumbCtx.Provider>
}

export const useCrumbs = () => useContext(CrumbCtx).crumbs

/** usePageMeta('Patients', [{ label: 'Patients', to: '/patients' }, { label: pet.name }]) */
export function usePageMeta(title, crumbs) {
  const { setCrumbs } = useContext(CrumbCtx)
  const key = JSON.stringify(crumbs)
  useEffect(() => {
    document.title = title ? `${title} · PawMed` : 'PawMed'
    setCrumbs([{ label: 'Dashboard', to: '/' }, ...(crumbs || [])])
  }, [title, key]) // eslint-disable-line react-hooks/exhaustive-deps
}
