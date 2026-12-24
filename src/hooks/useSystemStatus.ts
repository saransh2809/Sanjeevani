import { useCallback, useEffect, useState } from 'react'

export interface LiveSystemStatus {
  backend: boolean
  database: boolean
  bahmniConnected: boolean
  bahmniConfigured: boolean
  bahmniMessage: string
  loading: boolean
}

export function useSystemStatus() {
  const [status, setStatus] = useState<LiveSystemStatus>({
    backend: false,
    database: false,
    bahmniConnected: false,
    bahmniConfigured: false,
    bahmniMessage: 'Checking connectivity…',
    loading: true,
  })

  const refresh = useCallback(async () => {
    try {
      const [healthRes, emrRes] = await Promise.allSettled([
        fetch('/api/health', { headers: { Accept: 'application/json' } }),
        fetch('/api/emr/status', { headers: { Accept: 'application/json' } }),
      ])

      let backend = false
      let database = false
      if (healthRes.status === 'fulfilled' && healthRes.value.ok) {
        const data = await healthRes.value.json().catch(() => ({}))
        backend = data.status === 'healthy'
        database = data.database === 'connected'
      }

      let bahmniConnected = false
      let bahmniConfigured = false
      let bahmniMessage = 'Bahmni integration is disabled.'
      if (emrRes.status === 'fulfilled' && emrRes.value.ok) {
        const data = await emrRes.value.json().catch(() => ({}))
        bahmniConnected = Boolean(data.connected)
        bahmniConfigured = Boolean(data.configured)
        if (typeof data.message === 'string') bahmniMessage = data.message
      } else if (!backend) {
        bahmniMessage = 'Backend unavailable.'
      }

      setStatus({ backend, database, bahmniConnected, bahmniConfigured, bahmniMessage, loading: false })
    } catch {
      setStatus({ backend: false, database: false, bahmniConnected: false, bahmniConfigured: false, bahmniMessage: 'Cannot reach backend API.', loading: false })
    }
  }, [])

  useEffect(() => {
    void refresh()
    const id = window.setInterval(() => void refresh(), 30000)
    return () => window.clearInterval(id)
  }, [refresh])

  return { status, refresh }
}