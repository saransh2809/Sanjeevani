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

export function EMRQueue() {
  const [records, setRecords] = useState<QueueRecord[]>([])
  const [summary, setSummary] = useState<QueueSummary | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [selected, setSelected] = useState<QueueRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadQueue = useCallback(async () => {
    try {
      const [queueResponse, summaryResponse] = await Promise.all([
        fetch('/api/emr/queue'),
        fetch('/api/emr/queue/summary'),
      ])

      if (!queueResponse.ok || !summaryResponse.ok) {
        throw new Error('Unable to load EMR queue.')
      }

      const queueData = await queueResponse.json()
      const summaryData = await summaryResponse.json()

      setRecords(queueData.records ?? [])
      setSummary(summaryData)
      setError('')
    } catch {
      setError('Could not connect to the EMR queue. Check the backend.')
    } finally {
      setLoading(false)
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
    action: 'process' | 'retry' | 'fail',
  ) => {
    try {
      const options: RequestInit = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      }

      if (action === 'fail') {
        options.body = JSON.stringify({
          error_message: 'Manually marked for local demonstration.',
        })
      }

      const response = await fetch(
        `/api/emr/queue/${record.queue_id}/${action}`,
        options,
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Status update failed.')
      }

      await loadQueue()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Status update failed.',
      )
    }
  }

  const copyPayload = async (payload: unknown) => {
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(payload, null, 2),
      )
    } catch {
      setError('Unable to copy payload. Check clipboard permissions.')
    }
  }

  const statusStyle: Record<string, string> = {
    pending: 'bg-amber-100 text-amber-800',
    processing: 'bg-blue-100 text-blue-800',
    synced: 'bg-emerald-100 text-emerald-800',
    failed: 'bg-red-100 text-red-800',
  }

  return (
    <section className="mx-auto max-w-7xl space-y-6 px-6 py-8">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">
          EMR Integration Queue
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Review patient and visit records prepared for EMR integration.
        </p>
      </div>

      <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        <strong>Integration status:</strong> This is a local queue.
        Records are not being transmitted to a live Bahmni server.
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {summary && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
          {[
            ['Total', summary.total_records],
            ['Pending', summary.pending],
            ['Processing', summary.processing],
            ['Synced', summary.synced],
            ['Failed', summary.failed],
            ['Patients', summary.patient_records],
            ['Visits', summary.visit_records],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <p className="text-sm text-slate-500">{label}</p>
              <p className="mt-2 text-2xl font-bold text-slate-800">
                {value}
              </p>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(['all', 'pending', 'processing', 'synced', 'failed'] as Filter[]).map(
          (item) => (
            <button
              key={item}
              onClick={() => setFilter(item)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold capitalize ${
                filter === item
                  ? 'bg-emerald-700 text-white'
                  : 'border border-slate-200 bg-white text-slate-700'
              }`}
            >
              {item}
            </button>
          ),
        )}
      </div>

      {loading ? (
        <p className="py-8 text-center text-slate-500">
          Loading EMR records...
        </p>
      ) : filteredRecords.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
          No records found in this category.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-150 text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3">Record ID</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>

            <tbody>
              {filteredRecords.map((record) => (
                <tr
                  key={record.queue_id}
                  className="border-t border-slate-100"
                >
                  <td className="px-4 py-3 font-mono text-xs">
                    {record.entity_id}
                  </td>

                  <td className="px-4 py-3 capitalize">
                    {record.entity_type}
                  </td>

                  <td className="px-4 py-3 text-slate-500">
                    {new Date(record.created_at).toLocaleString()}
                  </td>

                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        statusStyle[record.status] ??
                        'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {record.status}
                    </span>
                  </td>

                  <td className="space-x-2 whitespace-nowrap px-4 py-3">
                    <button
                      onClick={() => setSelected(record)}
                      className="font-semibold text-emerald-700 hover:underline"
                    >
                      Preview
                    </button>

                    {record.status === 'pending' && (
                      <button
                        onClick={() => void updateStatus(record, 'process')}
                        className="font-semibold text-blue-700 hover:underline"
                      >
                        Start
                      </button>
                    )}

                    {record.status === 'processing' && (
                      <button
                        onClick={() => void updateStatus(record, 'fail')}
                        className="font-semibold text-red-700 hover:underline"
                      >
                        Mark Failed
                      </button>
                    )}

                    {record.status === 'failed' && (
                      <button
                        onClick={() => void updateStatus(record, 'retry')}
                        className="font-semibold text-emerald-700 hover:underline"
                      >
                        Retry
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div className="rounded-xl border border-emerald-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-slate-800">
                EMR Payload Preview
              </h3>
              <p className="text-sm text-slate-500">
                {selected.entity_type} · {selected.entity_id}
              </p>
            </div>

            <button
              onClick={() => setSelected(null)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              Close
            </button>
          </div>

          <div className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            Preview only. This JSON is not a confirmed Bahmni API payload
            and has not been transmitted externally.
          </div>

          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between">
              <h4 className="font-semibold text-slate-700">
                Standardized mapped payload
              </h4>

              <button
                onClick={() => void copyPayload(selected.mapped_payload)}
                className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white"
              >
                Copy JSON
              </button>
            </div>

            <pre className="max-h-96 overflow-auto rounded-lg bg-slate-950 p-4 text-xs text-emerald-300">
              {JSON.stringify(selected.mapped_payload, null, 2)}
            </pre>
          </div>

          {selected.error_message && (
            <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              Queue message: {selected.error_message}
            </p>
          )}
        </div>
      )}
    </section>
  )
}