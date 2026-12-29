import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export interface HealthcareCentre {
  centre_code: string
  name: string
  id_prefix: string
  role: 'main_centre' | 'sub_centre' | string
}

const DEFAULT_CENTRES: HealthcareCentre[] = [
  { centre_code: 'GAN', name: 'Ganiyari', id_prefix: 'GAN', role: 'main_centre' },
  { centre_code: 'SHI', name: 'Shivtarai', id_prefix: 'SHI', role: 'sub_centre' },
  { centre_code: 'SEM', name: 'Semaria', id_prefix: 'SEM', role: 'sub_centre' },
  { centre_code: 'BAM', name: 'Bamhni', id_prefix: 'BAM', role: 'sub_centre' },
]

interface CentreContextValue {
  centres: HealthcareCentre[]
  visitingCentre: string
  setVisitingCentre: (code: string) => void
  selectedCentre: HealthcareCentre
}

const CentreContext = createContext<CentreContextValue>({
  centres: DEFAULT_CENTRES,
  visitingCentre: 'GAN',
  setVisitingCentre: () => {},
  selectedCentre: DEFAULT_CENTRES[0],
})

export function CentreProvider({ children }: { children: ReactNode }) {
  const [centres, setCentres] = useState<HealthcareCentre[]>(DEFAULT_CENTRES)
  const [visitingCentre, setVisitingCentre] = useState<string>(() => {
    try {
      return window.localStorage.getItem('jss_visiting_centre') || 'GAN'
    } catch {
      return 'GAN'
    }
  })

  useEffect(() => {
    fetch('/api/centres')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.centres) && d.centres.length > 0) {
          setCentres(d.centres as HealthcareCentre[])
        }
      })
      .catch(() => {})
  }, [])

  const updateCentre = (code: string) => {
    setVisitingCentre(code)
    try {
      window.localStorage.setItem('jss_visiting_centre', code)
    } catch {
      // ignore storage errors
    }
  }

  const selectedCentre = centres.find((c) => c.centre_code === visitingCentre) || centres[0] || DEFAULT_CENTRES[0]

  return (
    <CentreContext.Provider
      value={{
        centres,
        visitingCentre: selectedCentre.centre_code,
        setVisitingCentre: updateCentre,
        selectedCentre,
      }}
    >
      {children}
    </CentreContext.Provider>
  )
}

export function useCentre() {
  return useContext(CentreContext)
}
