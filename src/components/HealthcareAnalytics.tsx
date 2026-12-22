import { useEffect, useState } from 'react'

type AnalyticsData = {
  total: number
  pending: number
  synced: number
  failed: number
}

const emptyData: AnalyticsData = {
  total: 0,
  pending: 0,
  synced: 0,
  failed: 0,
}

function getNumber(
  data: Record<string, unknown>,
  keys: string[]
): number {
  for (const key of keys) {
    const value = data[key]

    if (typeof value === 'number' && Number.isFinite(value)) {
      return value
    }
  }

  return 0
}

export function HealthcareAnalytics() {
  const [analytics, setAnalytics] = useState(emptyData)
  const [systemStatus, setSystemStatus] = useState('Checking...')
  const [loading, setLoading] = useState(true)
  const [lastUpdated, setLastUpdated] = useState('Not yet updated')
  const [error, setError] = useState('')

  async function loadAnalytics() {
    setLoading(true)
    setError('')

    try {
      const [healthResponse, queueResponse] = await Promise.all([
        fetch('/api/health'),
        fetch('/api/emr/queue/summary'),
      ])

      if (!healthResponse.ok || !queueResponse.ok) {
        throw new Error('One or more analytics endpoints are unavailable.')
      }

      const healthData = await healthResponse.json()
      const queueData = await queueResponse.json()

      const summary =
        queueData.summary && typeof queueData.summary === 'object'
          ? queueData.summary
          : queueData

      const data = summary as Record<string, unknown>

      setAnalytics({
        total: getNumber(data, ['total', 'total_records', 'total_count']),
        pending: getNumber(data, ['pending', 'pending_records', 'pending_count']),
        synced: getNumber(data, ['synced', 'synced_records', 'synced_count']),
        failed: getNumber(data, ['failed', 'failed_records', 'failed_count']),
      })

      setSystemStatus(
        healthData.status === 'healthy'
          ? 'Operational'
          : 'Needs attention'
      )

      setLastUpdated(new Date().toLocaleTimeString())
    } catch {
      setError('Unable to load analytics. Check that the backend is running.')
      setSystemStatus('Unavailable')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadAnalytics()
  }, [])

  const metrics = [
    {
      label: 'Total EMR Records',
      value: analytics.total,
      icon: '▤',
      description: 'Records in local integration queue',
      className: 'total',
    },
    {
      label: 'Pending Records',
      value: analytics.pending,
      icon: '◷',
      description: 'Waiting for processing',
      className: 'pending',
    },
    {
      label: 'Synced Records',
      value: analytics.synced,
      icon: '✓',
      description: 'Marked as synchronised',
      className: 'synced',
    },
    {
      label: 'Failed Records',
      value: analytics.failed,
      icon: '!',
      description: 'Require attention',
      className: 'failed',
    },
  ]

  const maxValue = Math.max(
    analytics.total,
    analytics.pending,
    analytics.synced,
    analytics.failed,
    1
  )

  return (
    <section className="kc-analytics">
      <div className="kc-analytics-header">
        <div>
          <span className="kc-analytics-eyebrow">
            SYSTEM INTELLIGENCE
          </span>
          <h2>Healthcare Analytics</h2>
          <p>
            Monitor EMR queue activity and healthcare system operations.
          </p>
        </div>

        <button
          className="kc-analytics-refresh"
          onClick={loadAnalytics}
          disabled={loading}
        >
          ↻ {loading ? 'Loading...' : 'Refresh'}
        </button>
      </div>

      <div className="kc-analytics-system">
        <div>
          <span className="kc-analytics-system-label">
            BACKEND SYSTEM STATUS
          </span>
          <strong>
            <span
              className={`kc-analytics-status-dot ${
                systemStatus === 'Operational' ? 'online' : 'offline'
              }`}
            />
            {systemStatus}
          </strong>
        </div>

        <span className="kc-analytics-updated">
          Last updated: {lastUpdated}
        </span>
      </div>

      {error && (
        <div className="kc-analytics-error">
          {error}
        </div>
      )}

      <div className="kc-analytics-grid">
        {metrics.map((metric) => (
          <article
            className={`kc-analytics-card ${metric.className}`}
            key={metric.label}
          >
            <div className="kc-analytics-card-top">
              <span>{metric.label}</span>
              <span className="kc-analytics-icon">{metric.icon}</span>
            </div>

            <strong className="kc-analytics-value">
              {loading ? '—' : metric.value}
            </strong>

            <p>{metric.description}</p>
          </article>
        ))}
      </div>

      <div className="kc-analytics-lower">
        <article className="kc-analytics-panel">
          <h3>EMR Queue Distribution</h3>
          <p className="kc-analytics-subtitle">
            Current record distribution in the local queue.
          </p>

          {[
            { label: 'Pending', value: analytics.pending },
            { label: 'Synced', value: analytics.synced },
            { label: 'Failed', value: analytics.failed },
          ].map((item) => (
            <div className="kc-analytics-bar-row" key={item.label}>
              <div className="kc-analytics-bar-heading">
                <span>{item.label}</span>
                <strong>{loading ? '—' : item.value}</strong>
              </div>

              <div className="kc-analytics-track">
                <div
                  className={`kc-analytics-fill ${item.label.toLowerCase()}`}
                  style={{
                    width: `${(item.value / maxValue) * 100}%`,
                  }}
                />
              </div>
            </div>
          ))}
        </article>

        <article className="kc-analytics-panel">
          <h3>Integration Insights</h3>
          <p className="kc-analytics-subtitle">
            Operational information from the current prototype.
          </p>

          <div className="kc-analytics-insight">
            <span>01</span>
            <div>
              <strong>Local Database</strong>
              <p>Patient and visit data are managed by the backend.</p>
            </div>
          </div>

          <div className="kc-analytics-insight">
            <span>02</span>
            <div>
              <strong>EMR Mapping</strong>
              <p>Local records can be prepared for Bahmni integration.</p>
            </div>
          </div>

          <div className="kc-analytics-insight">
            <span>03</span>
            <div>
              <strong>Live Integration</strong>
              <p>External Bahmni synchronisation is not configured yet.</p>
            </div>
          </div>
        </article>
      </div>

      <div className="kc-analytics-note">
        <strong>Data transparency:</strong> These statistics represent the
        local EMR integration queue, not total hospital patients or visits.
        A record marked synced should not be interpreted as proof of a
        successful external Bahmni transfer.
      </div>
    </section>
  )
}