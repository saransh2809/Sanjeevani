import '../styles/emr-integration.css'
import { useCallback, useEffect, useState } from 'react'

type ApiData = Record<string, unknown> | null

interface QueueRecord {
  queue_id: string
  entity_type: string
  entity_id: string
  status: string
  retry_count?: number
  created_at?: string
  updated_at?: string
  error_message?: string | null
}

interface AuditEvent {
  audit_id: string
  queue_id: string
  previous_status: string | null
  new_status: string
  action: string
  error_message: string | null
  changed_at: string
}

function getObject(value: unknown): ApiData {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }

  return null
}

function getText(value: unknown, fallback = 'Not available'): string {
  if (value === null || value === undefined || value === '') {
    return fallback
  }

  if (typeof value === 'boolean') {
    return value ? 'Supported' : 'Not active'
  }

  if (typeof value === 'string' || typeof value === 'number') {
    return String(value)
  }

  return fallback
}

function formatLabel(value: string): string {
  return value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function getBooleanStatus(value: unknown): boolean {
  return value === true
}

function formatDate(value?: string | null): string {
  if (!value) return 'Not available'

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return value
  }

  return date.toLocaleString()
}

function getStatusClass(status: string): string {
  switch (status.toLowerCase()) {
    case 'pending':
      return 'kc-status-neutral'
    case 'processing':
      return 'kc-status-good'
    case 'failed':
      return 'kc-status-bad'
    case 'synced':
      return 'kc-status-good'
    default:
      return 'kc-status-neutral'
  }
}

export function EMRIntegrationCentre() {
  const [status, setStatus] = useState<ApiData>(null)
  const [capabilities, setCapabilities] = useState<ApiData>(null)
  const [summary, setSummary] = useState<ApiData>(null)

  const [queueRecords, setQueueRecords] = useState<QueueRecord[]>([])
  const [selectedQueueId, setSelectedQueueId] = useState('')

  const [history, setHistory] = useState<AuditEvent[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState('')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [lastUpdated, setLastUpdated] = useState<string | null>(null)

  const loadIntegrationData = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const endpoints = [
        '/api/emr/status',
        '/api/emr/capabilities',
        '/api/emr/queue/summary',
        '/api/emr/queue',
      ]

      const results = await Promise.allSettled(
        endpoints.map(async (endpoint) => {
          const response = await fetch(endpoint)

          if (!response.ok) {
            throw new Error(`Request failed: ${response.status}`)
          }

          return getObject(await response.json())
        }),
      )

      const data = results.map((result) =>
        result.status === 'fulfilled' ? result.value : null,
      )

      setStatus(data[0])
      setCapabilities(data[1])
      setSummary(data[2])

      const queueData = data[3]
      const rawRecords = queueData?.records

      const records: QueueRecord[] = Array.isArray(rawRecords)
        ? rawRecords.filter(
            (record): record is QueueRecord =>
              record !== null &&
              typeof record === 'object' &&
              typeof (record as QueueRecord).queue_id === 'string',
          )
        : []

      setQueueRecords(records)

      if (
        selectedQueueId &&
        !records.some((record) => record.queue_id === selectedQueueId)
      ) {
        setSelectedQueueId('')
      }

      const failedCount = data.filter((item) => item === null).length

      if (failedCount === 4) {
        setError('Unable to retrieve EMR information. Check the backend.')
      } else if (failedCount > 0) {
        setError('Some integration information could not be retrieved.')
      }

      setLastUpdated(new Date().toLocaleTimeString())
    } catch {
      setError('Backend unavailable. Start FastAPI and refresh.')
    } finally {
      setLoading(false)
    }
  }, [selectedQueueId])

  const loadAuditHistory = useCallback(async (queueId: string) => {
    if (!queueId) {
      setHistory([])
      return
    }

    setHistoryLoading(true)
    setHistoryError('')

    try {
      const response = await fetch(
        `/api/emr/queue/${encodeURIComponent(queueId)}/history`,
      )

      if (!response.ok) {
        throw new Error(`Request failed: ${response.status}`)
      }

      const data = getObject(await response.json())
      const rawHistory = data?.history

      if (!Array.isArray(rawHistory)) {
        setHistory([])
        return
      }

      const events = rawHistory.filter(
        (event): event is AuditEvent =>
          event !== null &&
          typeof event === 'object' &&
          typeof (event as AuditEvent).audit_id === 'string',
      )

      setHistory(events)
    } catch {
      setHistoryError(
        'Unable to load audit history. Check the EMR backend.',
      )
      setHistory([])
    } finally {
      setHistoryLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadIntegrationData()
  }, [loadIntegrationData])

  useEffect(() => {
    void loadAuditHistory(selectedQueueId)
  }, [selectedQueueId, loadAuditHistory])

  const statusData = status ?? {}
  const capabilityData = capabilities ?? {}
  const summaryData = summary ?? {}

  const getCount = (keys: string[]) => {
    for (const key of keys) {
      const value = summaryData[key]

      if (typeof value === 'number' && Number.isFinite(value)) {
        return value
      }

      if (typeof value === 'string' && value.trim() !== '') {
        const parsed = Number(value)

        if (Number.isFinite(parsed)) {
          return parsed
        }
      }
    }

    return 0
  }

  const total = getCount(['total_records', 'total', 'total_count'])
  const pending = getCount(['pending', 'pending_count', 'queued'])
  const processing = getCount(['processing', 'processing_count'])
  const synced = getCount(['synced', 'synced_count', 'completed'])
  const failed = getCount(['failed', 'failed_count', 'errors'])

  const patientRecords = getCount(['patient_records'])
  const visitRecords = getCount(['visit_records'])

  const configured = getBooleanStatus(statusData.configured)
  const connected = getBooleanStatus(statusData.connected)

  const liveConnection = getBooleanStatus(
    summaryData.live_bahmni_connection,
  )

  const capabilityEntries = Object.entries(capabilityData)

  const provider = getText(statusData.provider, 'Bahmni')
  const mappingVersion = getText(
    statusData.mapping_version,
    'Not available',
  )

  const integrationStage = getText(
    capabilityData.integration_stage,
    'Not available',
  )

  const selectedRecord = queueRecords.find(
    (record) => record.queue_id === selectedQueueId,
  )

  return (
    <section className="kc-section">
      <div className="kc-integration-centre">

        {/* HEADER */}

        <div className="kc-integration-header">
          <div>
            <span className="kc-eyebrow">
              SYSTEM CONTROL PANEL
            </span>

            <h2>EMR Integration Centre</h2>

            <p>
              Monitor the integration infrastructure connecting
              community healthcare kiosks with electronic medical records.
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

        {/* ERROR */}

        {error && (
          <div className="kc-integration-alert" role="alert">
            {error}
          </div>
        )}

        {/* CONNECTION STATUS */}

        <div className="kc-integration-status-grid">

          <div className="kc-integration-status-card">
            <span className="kc-integration-label">
              BACKEND
            </span>

            <strong>
              {status ? 'API Responding' : 'Unavailable'}
            </strong>

            <span
              className={
                status ? 'kc-status-good' : 'kc-status-bad'
              }
            >
              {status ? '● Available' : '● Not responding'}
            </span>
          </div>

          <div className="kc-integration-status-card">
            <span className="kc-integration-label">
              BAHMNI CONFIGURATION
            </span>

            <strong>
              {configured ? 'Configured' : 'Not configured'}
            </strong>

            <span className="kc-status-neutral">
              {configured
                ? 'Configuration available'
                : 'Server configuration required'}
            </span>
          </div>

          <div className="kc-integration-status-card">
            <span className="kc-integration-label">
              BAHMNI CONNECTION
            </span>

            <strong>
              {connected ? 'Connected' : 'Not connected'}
            </strong>

            <span
              className={
                connected ? 'kc-status-good' : 'kc-status-neutral'
              }
            >
              {connected
                ? '● Connection verified'
                : '● Live connection inactive'}
            </span>
          </div>

        </div>

        {/* SYNCHRONIZATION OVERVIEW */}

        <div className="kc-integration-section-title">
          <div>
            <h3>Synchronization Overview</h3>

            <p>
              Current records in the local EMR synchronization queue.
            </p>
          </div>

          <span className="kc-prototype-tag">
            LOCAL QUEUE
          </span>
        </div>

        <div className="kc-integration-metrics">

          <div>
            <span>Total Records</span>
            <strong>{total}</strong>
          </div>

          <div>
            <span>Pending</span>
            <strong>{pending}</strong>
          </div>

          <div>
            <span>Processing</span>
            <strong>{processing}</strong>
          </div>

          <div>
            <span>Synced</span>
            <strong>{synced}</strong>
          </div>

          <div>
            <span>Failed</span>
            <strong>{failed}</strong>
          </div>

          <div>
            <span>Patient Records</span>
            <strong>{patientRecords}</strong>
          </div>

          <div>
            <span>Visit Records</span>
            <strong>{visitRecords}</strong>
          </div>

        </div>

        {/* EMR AUDIT HISTORY */}

        <div className="kc-integration-section-title">
          <div>
            <h3>EMR Synchronization Audit Trail</h3>

            <p>
              Review recorded queue events, status transitions,
              retry attempts and processing errors.
            </p>
          </div>

          <span className="kc-prototype-tag">
            AUDIT LOG
          </span>
        </div>

        <div className="kc-capabilities-list">

          <div className="kc-capability-row">
            <span>Select Queue Record</span>

            <select
              value={selectedQueueId}
              onChange={(event) =>
                setSelectedQueueId(event.target.value)
              }
              aria-label="Select EMR queue record"
              style={{
                maxWidth: '100%',
                minWidth: '220px',
                padding: '9px 12px',
                borderRadius: '8px',
                border: '1px solid #d5dce5',
                background: '#ffffff',
              }}
            >
              <option value="">
                Select a queue record
              </option>

              {queueRecords.map((record) => (
                <option
                  key={record.queue_id}
                  value={record.queue_id}
                >
                  {record.entity_type.toUpperCase()} —{' '}
                  {record.entity_id.slice(0, 18)} —{' '}
                  {record.status.toUpperCase()}
                </option>
              ))}
            </select>
          </div>

          {selectedRecord && (
            <>
              <div className="kc-capability-row">
                <span>Record Type</span>
                <strong>
                  {formatLabel(selectedRecord.entity_type)}
                </strong>
              </div>

              <div className="kc-capability-row">
                <span>Record Identifier</span>
                <strong>{selectedRecord.entity_id}</strong>
              </div>

              <div className="kc-capability-row">
                <span>Current Status</span>
                <strong className={getStatusClass(selectedRecord.status)}>
                  {formatLabel(selectedRecord.status)}
                </strong>
              </div>

              <div className="kc-capability-row">
                <span>Retry Attempts</span>
                <strong>{selectedRecord.retry_count ?? 0}</strong>
              </div>

              <div className="kc-capability-row">
                <span>Last Updated</span>
                <strong>
                  {formatDate(selectedRecord.updated_at)}
                </strong>
              </div>

              {selectedRecord.error_message && (
                <div className="kc-integration-alert" role="alert">
                  <strong>Latest processing error:</strong>
                  <p>{selectedRecord.error_message}</p>
                </div>
              )}
            </>
          )}

          {historyLoading && (
            <p className="kc-empty-state">
              Loading audit history...
            </p>
          )}

          {historyError && (
            <div className="kc-integration-alert" role="alert">
              {historyError}
            </div>
          )}

          {!historyLoading && !historyError && !selectedQueueId && (
            <p className="kc-empty-state">
              Select a queue record to inspect its audit history.
            </p>
          )}

          {!historyLoading &&
            !historyError &&
            selectedQueueId &&
            history.length === 0 && (
              <p className="kc-empty-state">
                No audit events are available for this record.
              </p>
            )}

          {!historyLoading && history.length > 0 && (
            <div style={{ overflowX: 'auto', marginTop: '16px' }}>
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  textAlign: 'left',
                }}
              >
                <thead>
                  <tr>
                    {[
                      'Action',
                      'Previous Status',
                      'New Status',
                      'Timestamp',
                      'Details',
                    ].map((heading) => (
                      <th
                        key={heading}
                        style={{
                          padding: '12px',
                          borderBottom: '1px solid #dce2e8',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {history.map((event) => (
                    <tr key={event.audit_id}>
                      <td
                        style={{
                          padding: '12px',
                          borderBottom: '1px solid #edf0f3',
                        }}
                      >
                        {formatLabel(event.action)}
                      </td>

                      <td
                        style={{
                          padding: '12px',
                          borderBottom: '1px solid #edf0f3',
                        }}
                      >
                        {event.previous_status
                          ? formatLabel(event.previous_status)
                          : 'Initial'}
                      </td>

                      <td
                        className={getStatusClass(event.new_status)}
                        style={{
                          padding: '12px',
                          borderBottom: '1px solid #edf0f3',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {formatLabel(event.new_status)}
                      </td>

                      <td
                        style={{
                          padding: '12px',
                          borderBottom: '1px solid #edf0f3',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {formatDate(event.changed_at)}
                      </td>

                      <td
                        style={{
                          padding: '12px',
                          borderBottom: '1px solid #edf0f3',
                          minWidth: '160px',
                        }}
                      >
                        {event.error_message || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

        </div>

        {/* INTEGRATION DETAILS */}

        <div className="kc-integration-section-title">
          <div>
            <h3>Integration Details</h3>

            <p>
              Current EMR provider and mapping information.
            </p>
          </div>
        </div>

        <div className="kc-capabilities-list">

          <div className="kc-capability-row">
            <span>EMR Provider</span>
            <strong>{provider}</strong>
          </div>

          <div className="kc-capability-row">
            <span>Mapping Version</span>
            <strong>{mappingVersion}</strong>
          </div>

          <div className="kc-capability-row">
            <span>Integration Stage</span>
            <strong>{integrationStage}</strong>
          </div>

          <div className="kc-capability-row">
            <span>Live Synchronization</span>
            <strong>{liveConnection ? 'Active' : 'Inactive'}</strong>
          </div>

        </div>

        {/* CAPABILITIES */}

        <div className="kc-integration-section-title">
          <div>
            <h3>Integration Capabilities</h3>

            <p>
              Features supported by the EMR integration backend.
            </p>
          </div>
        </div>

        <div className="kc-capabilities-list">

          {capabilityEntries.length > 0 ? (
            capabilityEntries.map(([key, value]) => (
              <div className="kc-capability-row" key={key}>
                <span>{formatLabel(key)}</span>

                <strong>
                  {getText(value)}
                </strong>
              </div>
            ))
          ) : (
            <p className="kc-empty-state">
              Capability information is unavailable.
            </p>
          )}

        </div>

        {/* ARCHITECTURE */}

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
              <small>Data mapping and queue</small>
            </div>

            <div className="kc-flow-arrow">→</div>

            <div className="kc-flow-node">
              <span>04</span>
              <strong>Bahmni EMR</strong>
              <small>External integration target</small>
            </div>

          </div>
        </div>

        {/* TRANSPARENCY */}

        <div className="kc-integration-disclaimer">
          <strong>Integration transparency</strong>

          <p>
            KiosksConnect currently supports local patient and visit
            mapping, synchronization queue management, status tracking,
            audit history and retry capabilities. Live synchronization
            with Bahmni requires server configuration, authentication
            and verified API communication. Queue records are not
            represented as successfully synchronized until actual
            synchronization is confirmed.
          </p>
        </div>

        {/* LAST UPDATED */}

        <div className="kc-integration-section-title">
          <p>
            Last checked: {lastUpdated ?? 'Not yet checked'}
          </p>
        </div>

      </div>
    </section>
  )
}