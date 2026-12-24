import { useCallback, useEffect, useState } from 'react'
import { AlertIcon, RefreshIcon } from './Icons'

interface QueueStats {
  total: number
  pending: number
  processing: number
  synced: number
  failed: number
}

export function StaffOverview() {
  const [stats, setStats] = useState<QueueStats>({ total: 0, pending: 0, processing: 0, synced: 0, failed: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadOverview = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/emr/queue')
      if (!response.ok) throw new Error('Unable to load EMR queue.')
      const data = await response.json()
      const records: Array<{ status?: string }> = Array.isArray(data)
        ? data
        : Array.isArray(data?.records)
          ? data.records
          : []

      setStats({
        total: records.length,
        pending: records.filter((r) => r.status?.toLowerCase() === 'pending').length,
        processing: records.filter((r) => r.status?.toLowerCase() === 'processing').length,
        synced: records.filter((r) => r.status?.toLowerCase() === 'synced').length,
        failed: records.filter((r) => r.status?.toLowerCase() === 'failed').length,
      })
    } catch {
      setError('Could not load local EMR queue metrics. Verify the FastAPI backend is running.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadOverview()
  }, [loadOverview])

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono-num text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--color-muted)]">
            Clinical Workspace
          </p>
          <h1 className="mt-1 text-[26px] font-semibold tracking-[-0.025em] text-[var(--color-text)]">
            Staff Dashboard
          </h1>
          <p className="mt-0.5 text-[13.5px] text-[var(--color-text-secondary)]">
            Look up registered patients, capture triage vitals, and track local EMR queue status.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3.5 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-surface)] disabled:opacity-50"
        >
          <RefreshIcon size={13} className={loading ? 'animate-spin' : ''} />
          <span>{loading ? 'Refreshing…' : 'Refresh Metrics'}</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-[8px] border border-[var(--color-err-border)] bg-[var(--color-err-bg)] px-4 py-2.5 text-sm text-[var(--color-err)]">
          <AlertIcon size={15} className="shrink-0" /><span>{error}</span>
        </div>
      )}

      {/* 4-column hairline KPI strip */}
      <div className="grid grid-cols-2 divide-x divide-y divide-[var(--color-border)] overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-panel)] lg:grid-cols-4 lg:divide-y-0">
        <div className="px-5 py-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--color-muted)]">Total Queue Records</span>
            <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--color-text-secondary)]">Local</span>
          </div>
          <p className="tabular-nums mt-2 text-3xl font-semibold tracking-[-0.03em] text-[var(--color-text)]">
            {loading ? '—' : stats.total}
          </p>
          <p className="mt-0.5 text-[11.5px] text-[var(--color-muted)]">Patients &amp; visits queued</p>
        </div>

        <div className="px-5 py-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--color-muted)]">Pending Sync</span>
            <span className="h-2 w-2 rounded-full bg-[var(--color-warn)]" />
          </div>
          <p className="tabular-nums mt-2 text-3xl font-semibold tracking-[-0.03em] text-[var(--color-warn)]">
            {loading ? '—' : stats.pending}
          </p>
          <p className="mt-0.5 text-[11.5px] text-[var(--color-muted)]">Awaiting Bahmni connection</p>
        </div>

        <div className="px-5 py-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--color-muted)]">Synced Successfully</span>
            <span className="h-2 w-2 rounded-full bg-[var(--color-ok)]" />
          </div>
          <p className="tabular-nums mt-2 text-3xl font-semibold tracking-[-0.03em] text-[var(--color-ok)]">
            {loading ? '—' : stats.synced}
          </p>
          <p className="mt-0.5 text-[11.5px] text-[var(--color-muted)]">Confirmed records</p>
        </div>

        <div className="px-5 py-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--color-muted)]">Failed Sync</span>
            <span className="h-2 w-2 rounded-full bg-[var(--color-err)]" />
          </div>
          <p className="tabular-nums mt-2 text-3xl font-semibold tracking-[-0.03em] text-[var(--color-err)]">
            {loading ? '—' : stats.failed}
          </p>
          <p className="mt-0.5 text-[11.5px] text-[var(--color-muted)]">Eligible for retry</p>
        </div>
      </div>
    </section>
  )
}