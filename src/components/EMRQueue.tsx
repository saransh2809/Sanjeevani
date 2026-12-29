import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertIcon, CloseIcon, RefreshIcon } from './Icons'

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

interface AuditEvent {
  audit_id: string
  previous_status: string | null
  new_status: string
  action: string
  error_message: string | null
  changed_at: string
}

interface QueueSummary {
  total_records: number
  pending: number
  processing: number
  synced: number
  failed: number
  requires_review?: number
}

type Filter = 'all' | 'pending' | 'processing' | 'synced' | 'failed' | 'requires_review'
type QueueAction = 'process' | 'retry' | 'fail' | 'sync' | 'resolve-review'

function statusBadgeClass(status: string): string {
  switch (status.toLowerCase()) {
    case 'synced': return 'border-[var(--color-ok-border)] bg-[var(--color-ok-bg)] text-[var(--color-ok)]'
    case 'processing': return 'border-[var(--color-info-border)] bg-[var(--color-info-bg)] text-[var(--color-info)]'
    case 'pending': return 'border-[var(--color-warn-border)] bg-[var(--color-warn-bg)] text-[var(--color-warn)]'
    case 'failed': return 'border-[var(--color-err-border)] bg-[var(--color-err-bg)] text-[var(--color-err)]'
    case 'requires_review': return 'border-[var(--color-warn-border)] bg-[var(--color-warn-bg)] text-[var(--color-warn)]'
    default: return 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)]'
  }
}

export function EMRQueue() {
  const [records, setRecords] = useState<QueueRecord[]>([])
  const [summary, setSummary] = useState<QueueSummary | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [selected, setSelected] = useState<QueueRecord | null>(null)
  const [auditHistory, setAuditHistory] = useState<AuditEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const loadQueue = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true)
    try {
      const [qRes, sRes] = await Promise.all([fetch('/api/emr/queue'), fetch('/api/emr/queue/summary')])
      if (!qRes.ok || !sRes.ok) throw new Error('Unable to retrieve EMR queue.')
      const qData = await qRes.json()
      const sData = await sRes.json()
      const list: QueueRecord[] = Array.isArray(qData?.records) ? qData.records : []
      setRecords(list)
      setSummary(sData as QueueSummary)
      setSelected((prev) => (prev ? list.find((r) => r.queue_id === prev.queue_id) ?? null : null))
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to EMR queue.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void loadQueue()
    const id = window.setInterval(() => void loadQueue(), 15000)
    return () => window.clearInterval(id)
  }, [loadQueue])

  useEffect(() => {
    if (!selected) { setAuditHistory([]); return }
    void fetch(`/api/emr/queue/${encodeURIComponent(selected.queue_id)}/history`)
      .then((r) => (r.ok ? r.json() : { history: [] }))
      .then((d) => setAuditHistory(Array.isArray(d?.history) ? d.history : []))
      .catch(() => setAuditHistory([]))
  }, [selected])

  const filtered = useMemo(
    () => (filter === 'all' ? records : records.filter((r) => r.status === filter)),
    [records, filter],
  )

  const runAction = async (record: QueueRecord, action: QueueAction) => {
    if (busyId) return
    setBusyId(record.queue_id)
    setError('')
    setNotice('')
    try {
      const init: RequestInit = { method: 'POST', headers: { 'Content-Type': 'application/json' } }
      if (action === 'fail') init.body = JSON.stringify({ error_message: 'Manually marked as failed.' })
      const res = await fetch(`/api/emr/queue/${encodeURIComponent(record.queue_id)}/${action}`, init)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof data?.detail === 'string' ? data.detail : 'Queue action failed.')
      setNotice(`Record ${record.queue_id.slice(0, 8)} updated via "${action}".`)
      await loadQueue()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update queue record.')
    } finally {
      setBusyId(null)
    }
  }


  const deleteRecord = async (record: QueueRecord) => {
    if (busyId) return
    const ok = window.confirm(
      `Delete queue record ${record.queue_id.slice(0, 10)} (${record.entity_type} · ${record.entity_id.slice(0, 10)})?\n\nThis removes only the EMR queue entry, not the underlying patient/visit record.`,
    )
    if (!ok) return
    setBusyId(record.queue_id)
    setError('')
    setNotice('')
    try {
      const res = await fetch(`/api/emr/queue/${encodeURIComponent(record.queue_id)}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof data?.detail === 'string' ? data.detail : 'Unable to delete queue record.')
      if (selected?.queue_id === record.queue_id) setSelected(null)
      setNotice(`Deleted queue record ${record.queue_id.slice(0, 8)}.`)
      await loadQueue()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete queue record.')
    } finally {
      setBusyId(null)
    }
  }

  const counts: Record<Filter, number> = {
    all: summary?.total_records ?? records.length,
    pending: summary?.pending ?? 0,
    processing: summary?.processing ?? 0,
    synced: summary?.synced ?? 0,
    failed: summary?.failed ?? 0,
    requires_review: summary?.requires_review ?? 0,
  }

  return (
    <section className="space-y-4">
      <div className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-panel)] px-4 py-2.5 text-xs text-[var(--color-text-secondary)]">
        <span className="font-semibold text-[var(--color-text)]">Workflow:</span>{' '}
        <span className="font-medium text-[var(--color-warn)]">Pending</span> → click <strong>Start</strong> (<span className="font-medium text-[var(--color-info)]">Processing</span>) → click <strong>Sync</strong> (sends to Bahmni &amp; marks <span className="font-medium text-[var(--color-ok)]">Synced</span> automatically once confirmed). Live completion requires <span className="font-mono-num">BAHMNI_ENABLED=true</span> on the Ganiyari network.
      </div>
      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-[8px] border border-[var(--color-err-border)] bg-[var(--color-err-bg)] px-4 py-2.5 text-sm text-[var(--color-err)]">
          <AlertIcon size={15} className="shrink-0" /><span>{error}</span>
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-[8px] border border-[var(--color-ok-border)] bg-[var(--color-ok-bg)] px-4 py-2 text-xs font-medium text-[var(--color-ok)]">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[1fr_360px]">
        {/* Queue table */}
        <div className="overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-panel)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] px-4 py-3">
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'pending', 'processing', 'synced', 'failed', 'requires_review'] as Filter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                  className={`h-7 rounded-[6px] border px-2.5 text-xs font-medium capitalize transition-colors ${
                    filter === f
                      ? 'border-[var(--color-accent-border)] bg-[var(--color-accent-soft)] font-semibold text-[var(--color-accent)]'
                      : 'border-[var(--color-border)] bg-[var(--color-panel)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]'
                  }`}
                >
                  {f.replace('_', ' ')} ({counts[f]})
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void loadQueue(true)}
              disabled={refreshing}
              className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-2.5 text-xs font-medium text-[var(--color-text)] hover:bg-[var(--color-surface)] disabled:opacity-50"
            >
              <RefreshIcon size={12} className={refreshing ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>

          {loading ? (
            <div className="px-6 py-12 text-center text-sm text-[var(--color-muted)]">Loading EMR sync queue…</div>
          ) : filtered.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-[var(--color-text)]">No records in this queue filter</p>
              <p className="mt-1 text-xs text-[var(--color-muted)]">
                Auto-refreshes every 15 seconds. Live Bahmni transmission is currently disabled.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface)] text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--color-muted)]">
                    <th className="px-4 py-2.5">Queue ID</th>
                    <th className="px-3 py-2.5">Entity</th>
                    <th className="px-3 py-2.5">Retries</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {filtered.map((rec) => {
                    const isSelected = selected?.queue_id === rec.queue_id
                    const isBusy = busyId === rec.queue_id
                    return (
                      <tr key={rec.queue_id} className={isSelected ? 'bg-[var(--color-accent-soft)]' : 'hover:bg-[var(--color-surface)]/50'}>
                        <td className="font-mono-num px-4 py-3 text-xs font-medium">{rec.queue_id.slice(0, 10)}</td>
                        <td className="px-3 py-3 text-xs">
                          <span className="capitalize">{rec.entity_type}</span> · <span className="font-mono-num text-[var(--color-muted)]">{rec.entity_id.slice(0, 10)}</span>
                        </td>
                        <td className="font-mono-num px-3 py-3 text-xs">{rec.retry_count ?? 0}</td>
                        <td className="px-3 py-3">
                          <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${statusBadgeClass(rec.status)}`}>
                            {rec.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="space-x-1.5 whitespace-nowrap px-4 py-3 text-right">
                          <button type="button" onClick={() => setSelected(rec)} className="h-7 rounded-[6px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-2.5 text-xs font-medium hover:bg-[var(--color-surface)]">
                            Inspect
                          </button>
                          {(rec.status === 'pending' || rec.status === 'failed') && (
                            <button type="button" disabled={isBusy} onClick={() => void runAction(rec, 'sync')} className="h-7 rounded-[6px] border border-[var(--color-info-border)] bg-[var(--color-info-bg)] px-2.5 text-xs font-semibold text-[var(--color-info)] disabled:opacity-50">Sync</button>
                          )}
                          {rec.status === 'pending' && (
                            <button type="button" disabled={isBusy} onClick={() => void runAction(rec, 'process')} className="h-7 rounded-[6px] border border-[var(--color-accent-border)] bg-[var(--color-accent-soft)] px-2.5 text-xs font-semibold text-[var(--color-accent)] disabled:opacity-50">
                              Start
                            </button>
                          )}
                          {rec.status === 'processing' && (
                            <button type="button" disabled={isBusy} onClick={() => void runAction(rec, 'fail')} className="h-7 rounded-[6px] border border-[var(--color-err-border)] bg-[var(--color-err-bg)] px-2.5 text-xs font-semibold text-[var(--color-err)] disabled:opacity-50">
                              Mark Failed
                            </button>
                          )}
                          {rec.status === 'failed' && (
                            <button type="button" disabled={isBusy} onClick={() => void runAction(rec, 'retry')} className="h-7 rounded-[6px] border border-[var(--color-ok-border)] bg-[var(--color-ok-bg)] px-2.5 text-xs font-semibold text-[var(--color-ok)] disabled:opacity-50">
                              Retry
                            </button>
                          )}
                          {rec.status === 'requires_review' && (
                            <button type="button" disabled={isBusy} onClick={() => void runAction(rec, 'resolve-review')} className="h-7 rounded-[6px] border border-[var(--color-ok-border)] bg-[var(--color-ok-bg)] px-2.5 text-xs font-semibold text-[var(--color-ok)] disabled:opacity-50">
                              Resolve
                            </button>
                          )}
                          {rec.status !== 'synced' && (
                            <button type="button" disabled={isBusy} onClick={() => void deleteRecord(rec)} className="h-7 rounded-[6px] border border-[var(--color-err-border)] bg-[var(--color-err-bg)] px-2.5 text-xs font-semibold text-[var(--color-err)] hover:opacity-90 disabled:opacity-50">
                              Delete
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
        </div>

        {/* Payload & Audit Inspector */}
        <div className="overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-panel)]">
          <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3">
            <h3 className="text-[13px] font-semibold text-[var(--color-text)]">Record Inspector</h3>
            {selected && (
              <button type="button" onClick={() => setSelected(null)} className="text-[var(--color-muted)] hover:text-[var(--color-text)]" aria-label="Close inspector">
                <CloseIcon size={14} />
              </button>
            )}
          </div>

          {!selected ? (
            <div className="p-5 text-xs leading-relaxed text-[var(--color-muted)]">
              Select a queue record to inspect its mapped Bahmni JSON payload and audit trail.
              <div className="mt-4 rounded-[7px] border border-[var(--color-warn-border)] bg-[var(--color-warn-bg)] p-3 text-[11.5px] text-[var(--color-warn)]">
                Live Bahmni transmission is inactive. Records stay in local SQLite queue management until a server is configured in <span className="font-mono-num">.env</span>.
              </div>
            </div>
          ) : (
            <div className="space-y-4 p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--color-text)]">Mapped Payload</span>
                <button
                  type="button"
                  onClick={() => void navigator.clipboard.writeText(JSON.stringify(selected.mapped_payload ?? {}, null, 2)).then(() => setNotice('Mapped JSON copied to clipboard.')).catch(() => setError('Clipboard copy failed.'))}
                  className="rounded-[6px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 py-1 text-[11px] font-medium hover:border-[var(--color-accent)]"
                >
                  Copy JSON
                </button>
              </div>
              <pre className="font-mono-num max-h-56 overflow-auto rounded-[8px] border border-[var(--color-border)] bg-[#0b1116] p-3 text-[11px] leading-relaxed text-[#7dd3c8]">
                {JSON.stringify(selected.mapped_payload ?? {}, null, 2)}
              </pre>
              {selected.error_message && (
                <div className="rounded-[7px] border border-[var(--color-err-border)] bg-[var(--color-err-bg)] p-2.5 text-[var(--color-err)]">
                  {selected.error_message}
                </div>
              )}
              {auditHistory.length > 0 && (
                <div>
                  <p className="mb-1.5 font-semibold text-[var(--color-text)]">Audit History ({auditHistory.length})</p>
                  <div className="space-y-1.5">
                    {auditHistory.map((ev) => (
                      <div key={ev.audit_id} className="rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5 text-[11px]">
                        <span className="font-semibold capitalize">{ev.action}</span>: {ev.previous_status ?? 'none'} → {ev.new_status}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}