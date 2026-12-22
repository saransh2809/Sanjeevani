import { useCallback, useEffect, useState } from 'react'

interface QueueRecord {
  id?: number
  status?: string
  record_type?: string
  created_at?: string
}

interface DashboardStats {
  total: number
  pending: number
  synced: number
  failed: number
}

export function StaffOverview() {
  const [stats, setStats] = useState<DashboardStats>({
    total: 0,
    pending: 0,
    synced: 0,
    failed: 0,
  })

  const [activities, setActivities] = useState<QueueRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const response = await fetch('/api/emr/queue')

      if (!response.ok) {
        throw new Error('Unable to load EMR queue')
      }

      const data = await response.json()

      const records: QueueRecord[] = Array.isArray(data)
        ? data
        : Array.isArray(data.items)
          ? data.items
          : Array.isArray(data.queue)
            ? data.queue
            : []

      const pending = records.filter(
        (record) => record.status?.toLowerCase() === 'pending',
      ).length

      const synced = records.filter(
        (record) => record.status?.toLowerCase() === 'synced',
      ).length

      const failed = records.filter(
        (record) => record.status?.toLowerCase() === 'failed',
      ).length

      setStats({
        total: records.length,
        pending,
        synced,
        failed,
      })

      setActivities(records.slice(-5).reverse())
    } catch {
      setError('Could not load dashboard information. Check the backend connection.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  const cards = [
    {
      title: 'Total EMR Records',
      value: stats.total,
      icon: '📋',
    },
    {
      title: 'Pending Sync',
      value: stats.pending,
      icon: '⏳',
    },
    {
      title: 'Successfully Synced',
      value: stats.synced,
      icon: '✓',
    },
    {
      title: 'Failed Records',
      value: stats.failed,
      icon: '⚠',
    },
  ]

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Staff Dashboard Overview</h2>
          <p className="text-sm text-(--color-muted)">
            Monitor patient record integration and EMR activity.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadDashboard()}
          disabled={loading}
          className="rounded-lg border border-(--color-border) px-4 py-2 text-sm font-medium hover:opacity-75 disabled:opacity-50"
        >
          ↻ {loading ? 'Loading...' : 'Refresh'}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <div
            key={card.title}
            className="rounded-xl border border-(--color-border) bg-(--color-panel) p-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm text-(--color-muted)">{card.title}</p>
              <span className="text-2xl">{card.icon}</span>
            </div>

            <p className="mt-3 text-3xl font-bold">
              {loading ? '—' : card.value}
            </p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-(--color-border) bg-(--color-panel) p-5">
        <h3 className="mb-4 text-lg font-bold">Recent EMR Activity</h3>

        {loading ? (
          <p className="text-sm text-(--color-muted)">Loading activity...</p>
        ) : activities.length === 0 ? (
          <p className="text-sm text-(--color-muted)">
            No EMR activity available yet.
          </p>
        ) : (
          <div className="space-y-3">
            {activities.map((record, index) => (
              <div
                key={record.id ?? index}
                className="flex flex-wrap items-center justify-between gap-3 border-b border-(--color-border) pb-3 last:border-0"
              >
                <div>
                  <p className="font-medium">
                    {record.record_type || 'EMR Record'}
                  </p>
                  <p className="text-xs text-(--color-muted)">
                    Record ID: {record.id ?? 'N/A'}
                  </p>
                </div>

                <span className="rounded-full bg-(--color-bg) px-3 py-1 text-xs font-semibold">
                  {record.status || 'Unknown'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <p className="text-xs text-(--color-muted)">
        Note: These statistics represent the local EMR synchronization queue,
        not the total number of registered patients or confirmed live Bahmni records.
      </p>
    </section>
  )
}