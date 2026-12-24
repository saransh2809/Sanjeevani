import { useCallback, useEffect, useMemo, useState } from 'react'

interface QueueRecord {
  queue_id: string
  entity_type: 'patient' | 'visit'
  entity_id: string
  payload: Record<string, unknown>
  mapped_payload?: Record<string, unknown>
  status: string
  created_at: string
  updated_at: string
  error_message?: string | null
  retry_count?: number
}

interface QueueSummary {
  total_records: number
  pending: number
  processing: number
  synced: number
  failed: number
  patient_records: number
  visit_records: number
}

type Filter = 'all' | 'pending' | 'processing' | 'synced' | 'failed'
type QueueAction = 'process' | 'retry' | 'fail'

function formatDate(value?: string): string {
  if (!value) return 'Not available'

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return 'Not available'
  }

  return date.toLocaleString()
}

function getStatusStyle(status: string): string {
  const styles: Record<string, string> = {
    pending: 'bg-amber-100 text-amber-800',
    processing: 'bg-blue-100 text-blue-800',
    synced: 'bg-emerald-100 text-emerald-800',
    failed: 'bg-red-100 text-red-800',
  }

  return styles[status] ?? 'bg-slate-100 text-slate-700'
}

async function readResponse(response: Response): Promise<Record<string, unknown>> {
  try {
    const data: unknown = await response.json()

    if (data && typeof data === 'object' && !Array.isArray(data)) {
      return data as Record<string, unknown>
    }
  } catch {
    // Handle empty or non-JSON responses below.
  }

  return {}
}

export function EMRQueue() {
  const [records, setRecords] = useState<QueueRecord[]>([])
  const [summary, setSummary] = useState<QueueSummary | null>(null)

  const [filter, setFilter] = useState<Filter>('all')
  const [selected, setSelected] = useState<QueueRecord | null>(null)

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [busyRecord, setBusyRecord] = useState<string | null>(null)

  const [lastUpdated, setLastUpdated] = useState<string | null>(null)

  const loadQueue = useCallback(async (manual = false) => {
    if (manual) {
      setRefreshing(true)
    }

    try {
      const [queueResponse, summaryResponse] = await Promise.all([
        fetch('/api/emr/queue'),
        fetch('/api/emr/queue/summary'),
      ])

      if (!queueResponse.ok || !summaryResponse.ok) {
        throw new Error('Unable to retrieve EMR queue information.')
      }

      const queueData = await readResponse(queueResponse)
      const summaryData = await readResponse(summaryResponse)

      const receivedRecords = Array.isArray(queueData.records)
        ? queueData.records as QueueRecord[]
        : []

      setRecords(receivedRecords)
      setSummary(summaryData as unknown as QueueSummary)

      setSelected((previous) => {
        if (!previous) return null

        return (
          receivedRecords.find(
            (record) => record.queue_id === previous.queue_id,
          ) ?? null
        )
      })

      setError('')
      setLastUpdated(new Date().toLocaleTimeString())
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not connect to the EMR queue.',
      )
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void loadQueue()

    const interval = window.setInterval(() => {
      void loadQueue()
    }, 15000)

    return () => window.clearInterval(interval)
  }, [loadQueue])

  const filteredRecords = useMemo(() => {
    if (filter === 'all') return records

    return records.filter((record) => record.status === filter)
  }, [records, filter])

  const updateStatus = async (
    record: QueueRecord,
    action: QueueAction,
  ) => {
    if (busyRecord) return

    setBusyRecord(record.queue_id)
    setActionError('')

    try {
      const options: RequestInit = {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      }

      if (action === 'fail') {
        options.body = JSON.stringify({
          error_message: 'Manually marked as failed for local demonstration.',
        })
      }

      const response = await fetch(
        `/api/emr/queue/${encodeURIComponent(record.queue_id)}/${action}`,
        options,
      )

      const data = await readResponse(response)

      if (!response.ok) {
        const message =
          typeof data.detail === 'string'
            ? data.detail
            : 'Queue status update failed.'

        throw new Error(message)
      }

      await loadQueue()
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Unable to update queue status.',
      )
    } finally {
      setBusyRecord(null)
    }
  }

  const copyPayload = async (payload: unknown) => {
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(payload ?? {}, null, 2),
      )
    } catch {
      setActionError(
        'Unable to copy payload. Check clipboard permissions.',
      )
    }
  }

  const metricCards = summary
    ? [
        ['Total Records', summary.total_records],
        ['Pending', summary.pending],
        ['Processing', summary.processing],
        ['Synced', summary.synced],
        ['Failed', summary.failed],
        ['Patients', summary.patient_records],
        ['Visits', summary.visit_records],
      ] as const
    : []

  return (
    <section className="mx-auto max-w-7xl space-y-6 px-6 py-8">

      {/* Header */}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">
            Integration Management
          </p>

          <h2 className="mt-1 text-2xl font-bold text-slate-800">
            EMR Integration Queue
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Monitor, review and manage patient and visit records prepared
            for EMR integration.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadQueue(true)}
          disabled={refreshing}
          className="rounded-lg bg-emerald-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {refreshing ? 'Refreshing...' : 'Refresh Queue'}
        </button>
      </div>

      {/* Integration disclaimer */}

      <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        <strong>Integration status:</strong> Local queue management is
        available. Records are not currently being transmitted to a live
        Bahmni server. A record cannot be marked as successfully synced
        without external confirmation.
      </div>

      {/* Errors */}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {actionError}
        </div>
      )}

      {/* Summary */}

      {summary && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
          {metricCards.map(([label, value]) => (
            <div
              key={label}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <p className="text-sm text-slate-500">
                {label}
              </p>

              <p className="mt-2 text-2xl font-bold text-slate-800">
                {value ?? 0}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Filters */}

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-slate-800">
            Queue Records
          </h3>

          <p className="text-xs text-slate-500">
            Auto-refreshes every 15 seconds
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            ['all', 'pending', 'processing', 'synced', 'failed'] as Filter[]
          ).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setFilter(item)}
              aria-pressed={filter === item}
              className={`rounded-lg px-4 py-2 text-sm font-semibold capitalize transition ${
                filter === item
                  ? 'bg-emerald-700 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:border-emerald-500'
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {/* Queue table */}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-slate-500">
          Loading EMR records...
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-lg font-semibold text-slate-700">
            No records found
          </p>

          <p className="mt-2 text-sm text-slate-500">
            There are currently no records in this queue category.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[760px] text-left text-sm">

            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-4">Record ID</th>
                <th className="px-4 py-4">Type</th>
                <th className="px-4 py-4">Created</th>
                <th className="px-4 py-4">Status</th>
                <th className="px-4 py-4">Retries</th>
                <th className="px-4 py-4">Actions</th>
              </tr>
            </thead>

            <tbody>
              {filteredRecords.map((record) => {
                const isBusy = busyRecord === record.queue_id

                return (
                  <tr
                    key={record.queue_id}
                    className="border-t border-slate-100 transition hover:bg-slate-50"
                  >
                    <td className="px-4 py-4 font-mono text-xs text-slate-700">
                      {record.entity_id}
                    </td>

                    <td className="px-4 py-4 capitalize text-slate-700">
                      {record.entity_type}
                    </td>

                    <td className="px-4 py-4 text-slate-500">
                      {formatDate(record.created_at)}
                    </td>

                    <td className="px-4 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${getStatusStyle(record.status)}`}
                      >
                        {record.status}
                      </span>
                    </td>

                    <td className="px-4 py-4 font-semibold text-slate-700">
                      {record.retry_count ?? 0}
                    </td>

                    <td className="space-x-3 whitespace-nowrap px-4 py-4">

                      <button
                        type="button"
                        onClick={() => {
                          setSelected(record)
                          setActionError('')
                        }}
                        className="font-semibold text-emerald-700 hover:underline"
                      >
                        Preview
                      </button>

                      {record.status === 'pending' && (
                        <button
                          type="button"
                          disabled={isBusy || busyRecord !== null}
                          onClick={() => void updateStatus(record, 'process')}
                          className="font-semibold text-blue-700 hover:underline disabled:opacity-50"
                        >
                          {isBusy ? 'Working...' : 'Start'}
                        </button>
                      )}

                      {record.status === 'processing' && (
                        <button
                          type="button"
                          disabled={isBusy || busyRecord !== null}
                          onClick={() => void updateStatus(record, 'fail')}
                          className="font-semibold text-red-700 hover:underline disabled:opacity-50"
                        >
                          {isBusy ? 'Working...' : 'Mark Failed'}
                        </button>
                      )}

                      {record.status === 'failed' && (
                        <button
                          type="button"
                          disabled={isBusy || busyRecord !== null}
                          onClick={() => void updateStatus(record, 'retry')}
                          className="font-semibold text-emerald-700 hover:underline disabled:opacity-50"
                        >
                          {isBusy ? 'Working...' : 'Retry'}
                        </button>
                      )}

                    </td>
                  </tr>
                )
              })}
            </tbody>

          </table>
        </div>
      )}

      {/* Last updated */}

      {lastUpdated && (
        <p className="text-right text-xs text-slate-400">
          Last updated: {lastUpdated}
        </p>
      )}

      {/* Payload preview */}

      {selected && (
        <div className="space-y-5 rounded-xl border border-emerald-200 bg-white p-5 shadow-sm">

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">
                Record Details
              </p>

              <h3 className="mt-1 text-lg font-bold text-slate-800">
                EMR Payload Preview
              </h3>

              <p className="mt-1 text-sm text-slate-500">
                {selected.entity_type} · {selected.entity_id}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSelected(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
          </div>

          {/* Record metadata */}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Queue ID</p>
              <p className="mt-1 break-all font-mono text-xs text-slate-800">
                {selected.queue_id}
              </p>
            </div>

            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Current Status</p>
              <span
                className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-semibold capitalize ${getStatusStyle(selected.status)}`}
              >
                {selected.status}
              </span>
            </div>

            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Retry Count</p>
              <p className="mt-1 font-bold text-slate-800">
                {selected.retry_count ?? 0}
              </p>
            </div>

            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Last Updated</p>
              <p className="mt-1 text-xs text-slate-800">
                {formatDate(selected.updated_at)}
              </p>
            </div>

          </div>

          {/* Disclaimer */}

          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            <strong>Preview only:</strong> This is a locally mapped JSON
            representation. It is not a confirmed Bahmni API payload and
            has not been transmitted externally.
          </div>

          {/* Mapped payload */}

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
              <h4 className="font-semibold text-slate-700">
                Standardized Mapped Payload
              </h4>

              <button
                type="button"
                onClick={() => void copyPayload(selected.mapped_payload)}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800"
              >
                Copy JSON
              </button>
            </div>

            <pre className="max-h-96 overflow-auto rounded-lg bg-slate-950 p-4 text-xs leading-6 text-emerald-300">
              {JSON.stringify(selected.mapped_payload ?? {}, null, 2)}
            </pre>
          </div>

          {/* Original payload */}

          <details className="rounded-lg border border-slate-200 p-4">
            <summary className="cursor-pointer font-semibold text-slate-700">
              View Original Application Payload
            </summary>

            <pre className="mt-3 max-h-80 overflow-auto rounded-lg bg-slate-950 p-4 text-xs leading-6 text-sky-300">
              {JSON.stringify(selected.payload ?? {}, null, 2)}
            </pre>
          </details>

          {/* Error information */}

          {selected.error_message && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4">
              <h4 className="font-semibold text-red-800">
                Queue Error Information
              </h4>

              <p className="mt-2 break-words text-sm text-red-700">
                {selected.error_message}
              </p>
            </div>
          )}

        </div>
      )}

    </section>
  )
}