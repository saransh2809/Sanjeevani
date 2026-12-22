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
    <section className="mb-6 rounded-2xl border border-[var(--color-border)] bg-[var(--color-panel)] p-5 text-[var(--color-text)] shadow-sm transition-colors duration-300">

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">
            ◈ EMR Integration Status
          </h2>

          <p className="mt-1 text-sm text-[var(--color-muted)]">
            System and Bahmni integration monitoring
          </p>
        </div>

        <button
          type="button"
          onClick={() => void checkConnection()}
          disabled={status.loading}
          className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2 text-sm font-semibold text-[var(--color-text)] transition hover:opacity-75 disabled:cursor-not-allowed disabled:opacity-50"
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
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-700 dark:text-red-300"
        >
          {status.error}
        </div>
      )}

      {!status.loading && status.backend && (
        <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300">
          Backend is operational. Live Bahmni connectivity has not yet been verified.
        </div>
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
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 transition-colors duration-300">

      <p className="text-sm font-medium text-[var(--color-muted)]">
        {label}
      </p>

      <div className="mt-3 flex items-center gap-2">

        <span
          className={`h-2.5 w-2.5 rounded-full ${
            loading
              ? 'animate-pulse bg-amber-500'
              : connected
                ? 'bg-emerald-500'
                : 'bg-red-500'
          }`}
        />

        <p
          className={`text-sm font-bold ${
            loading
              ? 'text-amber-600 dark:text-amber-300'
              : connected
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
          }`}
        >
          {loading
            ? 'Checking...'
            : connected
              ? 'Connected'
              : 'Not connected'}
        </p>

      </div>
    </div>
  )
}