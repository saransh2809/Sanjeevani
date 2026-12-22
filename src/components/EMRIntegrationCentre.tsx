import { useCallback, useEffect, useState } from 'react'

type ApiData = Record<string, unknown> | unknown[] | null

function getObject(value: ApiData): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }

  return {}
}

function getText(value: unknown, fallback = 'Not available'): string {
  if (value === null || value === undefined || value === '') return fallback

  if (typeof value === 'boolean') return value ? 'Yes' : 'No'

  if (typeof value === 'string' || typeof value === 'number') {
    return String(value)
  }

  return fallback
}

export function EMRIntegrationCentre() {
  const [status, setStatus] = useState<ApiData>(null)
  const [capabilities, setCapabilities] = useState<ApiData>(null)
  const [summary, setSummary] = useState<ApiData>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadIntegrationData = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const results = await Promise.allSettled([
        fetch('/api/emr/status'),
        fetch('/api/emr/capabilities'),
        fetch('/api/emr/queue/summary'),
      ])

      const data: ApiData[] = []

      for (const result of results) {
        if (result.status !== 'fulfilled' || !result.value.ok) {
          data.push(null)
          continue
        }

        try {
          data.push(await result.value.json())
        } catch {
          data.push(null)
        }
      }

      setStatus(data[0])
      setCapabilities(data[1])
      setSummary(data[2])

      if (data.every((item) => item === null)) {
        setError('Unable to retrieve EMR integration information.')
      }
    } catch {
      setError('Backend unavailable. Start the FastAPI server and refresh.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadIntegrationData()
  }, [loadIntegrationData])

  const statusData = getObject(status)
  const summaryData = getObject(summary)
  const capabilityData = getObject(capabilities)

  const getCount = (keys: string[]) => {
    for (const key of keys) {
      const value = summaryData[key]

      if (typeof value === 'number') return value

      if (typeof value === 'string' && value.trim() !== '') {
        const parsed = Number(value)
        if (Number.isFinite(parsed)) return parsed
      }
    }

    return 0
  }

  const pending = getCount(['pending', 'pending_count', 'queued'])
  const synced = getCount(['synced', 'synced_count', 'completed'])
  const failed = getCount(['failed', 'failed_count', 'errors'])
  const total = getCount(['total', 'total_count', 'count'])

  const configured =
    statusData.configured === true ||
    statusData.is_configured === true

  const connected =
    statusData.connected === true ||
    statusData.is_connected === true

  const capabilityEntries = Object.entries(capabilityData)

  return (
    <section className="kc-section">
      <div className="kc-integration-centre">
        <div className="kc-integration-header">
          <div>
            <span className="kc-eyebrow">SYSTEM CONTROL PANEL</span>
            <h2>EMR Integration Centre</h2>
            <p>
              Monitor the integration foundation connecting community
              healthcare kiosks with electronic medical records.
            </p>
          </div>

          <button
            type="button"
            className="kc-primary-button"
            onClick={() => void loadIntegrationData()}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : '↻ Refresh Status'}
          </button>
        </div>

        {error && (
          <div className="kc-integration-alert">
            {error}
          </div>
        )}

        <div className="kc-integration-status-grid">
          <div className="kc-integration-status-card">
            <span className="kc-integration-label">BACKEND</span>
            <strong>
              {status ? 'API Responding' : 'Unavailable'}
            </strong>
            <span className={status ? 'kc-status-good' : 'kc-status-bad'}>
              {status ? '● Available' : '● Not responding'}
            </span>
          </div>

          <div className="kc-integration-status-card">
            <span className="kc-integration-label">BAHMNI CONFIGURATION</span>
            <strong>{configured ? 'Configured' : 'Not configured'}</strong>
            <span className="kc-status-neutral">
              Configuration status
            </span>
          </div>

          <div className="kc-integration-status-card">
            <span className="kc-integration-label">BAHMNI CONNECTION</span>
            <strong>{connected ? 'Connected' : 'Not verified'}</strong>
            <span className="kc-status-neutral">
              External connection status
            </span>
          </div>
        </div>

        <div className="kc-integration-section-title">
          <div>
            <h3>Synchronization Overview</h3>
            <p>Local EMR queue information returned by the backend.</p>
          </div>
          <span className="kc-prototype-tag">LOCAL PROTOTYPE</span>
        </div>

        <div className="kc-integration-metrics">
          <div>
            <span>Total records</span>
            <strong>{total}</strong>
          </div>

          <div>
            <span>Pending</span>
            <strong>{pending}</strong>
          </div>

          <div>
            <span>Synced</span>
            <strong>{synced}</strong>
          </div>

          <div>
            <span>Failed</span>
            <strong>{failed}</strong>
          </div>
        </div>

        <div className="kc-integration-section-title">
          <div>
            <h3>Integration Capabilities</h3>
            <p>Capabilities reported by the EMR backend.</p>
          </div>
        </div>

        <div className="kc-capabilities-list">
          {capabilityEntries.length > 0 ? (
            capabilityEntries.map(([key, value]) => (
              <div className="kc-capability-row" key={key}>
                <span>{key.replace(/_/g, ' ')}</span>
                <strong>{getText(value)}</strong>
              </div>
            ))
          ) : (
            <p className="kc-empty-state">
              Capability information is not currently available.
            </p>
          )}
        </div>

        <div className="kc-integration-flow">
          <h3>Integration Architecture</h3>

          <div className="kc-flow-steps">
            <div className="kc-flow-node">
              <span>01</span>
              <strong>Healthcare Kiosk</strong>
              <small>Patient registration</small>
            </div>

            <div className="kc-flow-arrow">→</div>

            <div className="kc-flow-node">
              <span>02</span>
              <strong>FastAPI Backend</strong>
              <small>Validation and processing</small>
            </div>

            <div className="kc-flow-arrow">→</div>

            <div className="kc-flow-node">
              <span>03</span>
              <strong>EMR Adapter</strong>
              <small>Data mapping</small>
            </div>

            <div className="kc-flow-arrow">→</div>

            <div className="kc-flow-node">
              <span>04</span>
              <strong>Bahmni EMR</strong>
              <small>External integration target</small>
            </div>
          </div>
        </div>

        <div className="kc-integration-disclaimer">
          <strong>Integration transparency</strong>
          <p>
            This prototype currently demonstrates local data mapping,
            queue management and integration monitoring. A live Bahmni
            connection requires a configured and verified Bahmni instance,
            authentication and successful API communication.
          </p>
        </div>
      </div>
    </section>
  )
}