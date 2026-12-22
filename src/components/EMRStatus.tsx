import { useCallback, useEffect, useState } from 'react'

interface EMRStatusData {
  provider?: string
  configured: boolean
  connected: boolean
  mapping_available?: boolean
  mapping_version?: string
  message: string
}

interface EMRCapabilities {
  patient_mapping?: boolean
  visit_mapping?: boolean
  payload_preview?: boolean
  sync_queue?: boolean
  live_patient_sync?: boolean
  live_visit_sync?: boolean
  integration_stage?: string
}

export function EMRStatus() {
  const [status, setStatus] = useState<EMRStatusData | null>(null)
  const [capabilities, setCapabilities] =
    useState<EMRCapabilities | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadStatus = useCallback(async () => {
    setLoading(true)

    try {
      const [statusResponse, capabilityResponse] = await Promise.all([
        fetch('/api/emr/status'),
        fetch('/api/emr/capabilities'),
      ])

      if (!statusResponse.ok || !capabilityResponse.ok) {
        throw new Error('Unable to retrieve integration status.')
      }

      const statusData = await statusResponse.json()
      const capabilityData = await capabilityResponse.json()

      setStatus(statusData)
      setCapabilities(capabilityData)
      setError('')
    } catch {
      setError('Backend connection unavailable. Check the API server.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  const indicators = [
    {
      label: 'Backend integration',
      active: Boolean(status?.configured),
      description: status?.configured ? 'Configured' : 'Not configured',
    },
    {
      label: 'Bahmni connection',
      active: Boolean(status?.connected),
      description: status?.connected ? 'Connected' : 'Not connected',
    },
    {
      label: 'Patient mapping',
      active: Boolean(capabilities?.patient_mapping),
      description: capabilities?.patient_mapping ? 'Available' : 'Unavailable',
    },
    {
      label: 'Visit mapping',
      active: Boolean(capabilities?.visit_mapping),
      description: capabilities?.visit_mapping ? 'Available' : 'Unavailable',
    },
    {
      label: 'Local EMR queue',
      active: Boolean(capabilities?.sync_queue),
      description: capabilities?.sync_queue ? 'Available' : 'Unavailable',
    },
  ]

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 px-5 py-4 md:px-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-lg text-emerald-700">
              ◈
            </span>
            <h2 className="font-bold text-slate-800">
              EMR Integration Status
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            System and Bahmni integration monitoring
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadStatus()}
          disabled={loading}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 transition hover:border-emerald-300 hover:text-emerald-700 disabled:opacity-50"
        >
          {loading ? 'Refreshing...' : '↻ Refresh'}
        </button>
      </div>

      <div className="p-5 md:p-6">
        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        ) : loading && !status ? (
          <p className="py-4 text-sm text-slate-500">
            Loading integration status...
          </p>
        ) : status ? (
          <>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  External EMR Provider
                </p>
                <p className="mt-1 text-lg font-bold text-slate-800">
                  {status.provider || 'Bahmni'}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  {status.message}
                </p>
              </div>

              <span
                className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                  status.connected
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {status.connected ? '● Connected' : '● Offline'}
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {indicators.map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-slate-200 p-3"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        item.active ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                    />

                    <span className="text-xs font-semibold text-slate-600">
                      {item.label}
                    </span>
                  </div>

                  <p
                    className={`mt-2 text-sm font-bold ${
                      item.active
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {item.description}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <div className="text-xs text-slate-500">
                Integration stage:{' '}
                <strong className="text-slate-700">
                  {capabilities?.integration_stage || 'Not available'}
                </strong>
              </div>

              <div className="text-xs text-slate-500">
                Mapping version:{' '}
                <strong className="text-slate-700">
                  {status.mapping_version || 'Not available'}
                </strong>
              </div>
            </div>

            <div className="mt-4 rounded-lg border border-blue-100 bg-blue-50 p-3 text-xs leading-5 text-blue-800">
              Local patient and visit mapping is available. Live Bahmni
              synchronization is not implemented. No records are being
              transmitted to an external EMR.
            </div>
          </>
        ) : null}
      </div>
    </section>
  )
}