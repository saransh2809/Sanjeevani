import { useCallback, useEffect, useState } from 'react'

interface ConnectionInfo {
  backend: boolean
  database: boolean
  loading: boolean
  error: string
}

export function EMRStatus() {
  const [status, setStatus] = useState<ConnectionInfo>({
    backend: false,
    database: false,
    loading: true,
    error: '',
  })

  const checkConnection = useCallback(async () => {
    setStatus((previous) => ({
      ...previous,
      loading: true,
      error: '',
    }))

    try {
      const response = await fetch('/api/health', {
        method: 'GET',
        headers: { Accept: 'application/json' },
      })

      if (!response.ok) {
        throw new Error(`Backend returned HTTP ${response.status}`)
      }

      const data = await response.json()

      setStatus({
        backend: data.status === 'healthy',
        database: data.database === 'connected',
        loading: false,
        error: '',
      })
    } catch {
      setStatus({
        backend: false,
        database: false,
        loading: false,
        error: 'Cannot connect to FastAPI. Check that the backend server is running.',
      })
    }
  }, [])

  useEffect(() => {
    void checkConnection()

    const interval = window.setInterval(() => {
      void checkConnection()
    }, 30000)

    return () => window.clearInterval(interval)
  }, [checkConnection])

  return (
    <section className="rounded-xl border border-(--color-border) bg-(--color-panel) p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">◈ EMR Integration Status</h2>
          <p className="text-sm text-(--color-muted)">
            System and Bahmni integration monitoring
          </p>
        </div>

        <button
          type="button"
          onClick={() => void checkConnection()}
          disabled={status.loading}
          className="rounded-lg border border-(--color-border) px-4 py-2 text-sm font-medium hover:opacity-75 disabled:opacity-50"
        >
          ↻ {status.loading ? 'Checking...' : 'Refresh'}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatusItem
          label="Backend API"
          connected={status.backend}
          loading={status.loading}
        />

        <StatusItem
          label="Database"
          connected={status.database}
          loading={status.loading}
        />

        <StatusItem
          label="Bahmni EMR"
          connected={false}
          loading={false}
        />
      </div>

      {!status.loading && status.error && (
        <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {status.error}
        </p>
      )}

      {!status.loading && status.backend && (
        <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          Backend is operational. Live Bahmni connectivity has not yet been verified.
        </p>
      )}
    </section>
  )
}

function StatusItem({
  label,
  connected,
  loading,
}: {
  label: string
  connected: boolean
  loading: boolean
}) {
  return (
    <div className="rounded-lg border border-(--color-border) p-4">
      <p className="text-sm text-(--color-muted)">{label}</p>

      <p className="mt-2 font-semibold">
        {loading
          ? 'Checking...'
          : connected
            ? '● Connected'
            : '● Not connected'}
      </p>
    </div>
  )
}