import { useCallback, useEffect, useState } from 'react'
import { AlertIcon, ArrowRightIcon, RefreshIcon } from './Icons'

type ApiObj = Record<string, unknown> | null

function asObj(value: unknown): ApiObj {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

function formatLabel(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

export function EMRIntegrationCentre() {
  const [health, setHealth] = useState<ApiObj>(null)
  const [status, setStatus] = useState<ApiObj>(null)
  const [capabilities, setCapabilities] = useState<ApiObj>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const endpoints = ['/api/health', '/api/emr/status', '/api/emr/capabilities']
      const results = await Promise.allSettled(
        endpoints.map(async (url) => {
          const res = await fetch(url)
          if (!res.ok) throw new Error(`HTTP ${res.status}`)
          return asObj(await res.json())
        }),
      )
      const [h, s, c] = results.map((r) => (r.status === 'fulfilled' ? r.value : null))
      setHealth(h)
      setStatus(s)
      setCapabilities(c)
      if (!h && !s && !c) setError('Unable to reach the FastAPI backend. Start the backend server and refresh.')
    } catch {
      setError('Backend unavailable. Start FastAPI and refresh.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void loadData() }, [loadData])

  const apiOk = health?.status === 'healthy'
  const dbOk = health?.database === 'connected'
  const bahmniConnected = status?.connected === true
  const bahmniConfigured = status?.configured === true
  const mappingVersion = typeof status?.mapping_version === 'string' ? status.mapping_version : '1.1'
  const bahmniMessage = typeof status?.message === 'string' ? status.message : 'Bahmni integration is disabled.'

  const capEntries = Object.entries(capabilities ?? {}).filter(([k]) => typeof capabilities?.[k] === 'boolean')

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono-num text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--color-muted)]">
            Interoperability Console
          </p>
          <h1 className="mt-1 text-[26px] font-semibold tracking-[-0.025em] text-[var(--color-text)]">
            EMR Integration &amp; Sync Queue
          </h1>
          <p className="mt-0.5 text-[13.5px] text-[var(--color-text-secondary)]">
            Monitor FastAPI, local SQLite queue state, and Bahmni EMR connectivity from one workspace.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex h-9 items-center gap-1.5 rounded-[7px] bg-[var(--color-accent)] px-4 text-[13px] font-semibold text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-strong)] disabled:opacity-60"
        >
          <RefreshIcon size={13} className={loading ? 'animate-spin' : ''} />
          <span>{loading ? 'Checking…' : 'Refresh Status'}</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-[8px] border border-[var(--color-err-border)] bg-[var(--color-err-bg)] px-4 py-2.5 text-sm text-[var(--color-err)]">
          <AlertIcon size={15} className="shrink-0" /><span>{error}</span>
        </div>
      )}

      {/* 3-node connection strip */}
      <div className="grid grid-cols-1 divide-y divide-[var(--color-border)] overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-panel)] md:grid-cols-3 md:divide-x md:divide-y-0">
        <div className="flex items-center justify-between px-5 py-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--color-muted)]">FastAPI Backend</p>
            <p className="mt-1 text-[17px] font-semibold text-[var(--color-text)]">{apiOk ? 'Operational' : 'Offline'}</p>
            <p className="font-mono-num mt-0.5 text-[11.5px] text-[var(--color-muted)]">127.0.0.1:8000 · v1.0.0</p>
          </div>
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium ${apiOk ? 'border-[var(--color-ok-border)] bg-[var(--color-ok-bg)] text-[var(--color-ok)]' : 'border-[var(--color-err-border)] bg-[var(--color-err-bg)] text-[var(--color-err)]'}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${apiOk ? 'bg-[var(--color-ok)]' : 'bg-[var(--color-err)]'}`} />
            {apiOk ? 'Connected' : 'Offline'}
          </span>
        </div>

        <div className="flex items-center justify-between px-5 py-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--color-muted)]">SQLite Database</p>
            <p className="mt-1 text-[17px] font-semibold text-[var(--color-text)]">{dbOk ? 'Connected' : 'Unavailable'}</p>
            <p className="font-mono-num mt-0.5 text-[11.5px] text-[var(--color-muted)]">sanjeevani.db · Local</p>
          </div>
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium ${dbOk ? 'border-[var(--color-ok-border)] bg-[var(--color-ok-bg)] text-[var(--color-ok)]' : 'border-[var(--color-err-border)] bg-[var(--color-err-bg)] text-[var(--color-err)]'}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${dbOk ? 'bg-[var(--color-ok)]' : 'bg-[var(--color-err)]'}`} />
            {dbOk ? 'Healthy' : 'Error'}
          </span>
        </div>

        <div className="flex items-center justify-between px-5 py-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--color-muted)]">Bahmni EMR</p>
            <p className="mt-1 text-[17px] font-semibold text-[var(--color-text)]">
              {bahmniConnected ? 'Connected' : bahmniConfigured ? 'Configured' : 'Disabled'}
            </p>
            <p className="font-mono-num mt-0.5 text-[11.5px] text-[var(--color-muted)]">Mapping v{mappingVersion} ready</p>
          </div>
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium ${bahmniConnected ? 'border-[var(--color-ok-border)] bg-[var(--color-ok-bg)] text-[var(--color-ok)]' : 'border-[var(--color-warn-border)] bg-[var(--color-warn-bg)] text-[var(--color-warn)]'}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${bahmniConnected ? 'bg-[var(--color-ok)]' : 'bg-[var(--color-warn)]'}`} />
            {bahmniConnected ? 'Live' : 'Standby'}
          </span>
        </div>
      </div>

      {/* 4-step pipeline */}
      <div className="grid grid-cols-1 items-center gap-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-panel)] px-5 py-4 md:grid-cols-[1fr_20px_1fr_20px_1fr_20px_1fr]">
        <div>
          <p className="font-mono-num text-[10.5px] font-semibold text-[var(--color-accent)]">STEP 01</p>
          <p className="text-[13.5px] font-semibold text-[var(--color-text)]">Kiosk / Staff Intake</p>
          <p className="text-[11.5px] text-[var(--color-muted)]">Validated via Pydantic</p>
        </div>
        <ArrowRightIcon size={14} className="hidden text-[var(--color-border-strong)] md:block" />
        <div>
          <p className="font-mono-num text-[10.5px] font-semibold text-[var(--color-accent)]">STEP 02</p>
          <p className="text-[13.5px] font-semibold text-[var(--color-text)]">SQLite Persistence</p>
          <p className="text-[11.5px] text-[var(--color-muted)]">Patients &amp; visits stored</p>
        </div>
        <ArrowRightIcon size={14} className="hidden text-[var(--color-border-strong)] md:block" />
        <div>
          <p className="font-mono-num text-[10.5px] font-semibold text-[var(--color-accent)]">STEP 03</p>
          <p className="text-[13.5px] font-semibold text-[var(--color-text)]">EMR Adapter Queue</p>
          <p className="text-[11.5px] text-[var(--color-muted)]">Retry &amp; audit history</p>
        </div>
        <ArrowRightIcon size={14} className="hidden text-[var(--color-border-strong)] md:block" />
        <div>
          <p className="font-mono-num text-[10.5px] font-semibold text-[var(--color-warn)]">STEP 04</p>
          <p className="text-[13.5px] font-semibold text-[var(--color-text)]">Bahmni OpenMRS</p>
          <p className="text-[11.5px] text-[var(--color-muted)]">{bahmniMessage}</p>
        </div>
      </div>

      {/* Adapter Capabilities compact strip */}
      {capEntries.length > 0 && (
        <div className="overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-panel)]">
          <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--color-muted)]">Adapter Capabilities</h2>
            <span className="font-mono-num text-[11px] text-[var(--color-muted)]">
              {typeof capabilities?.integration_stage === 'string' ? capabilities.integration_stage : 'Local Queue'}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-px bg-[var(--color-border)] sm:grid-cols-2 lg:grid-cols-3">
            {capEntries.map(([key, val]) => (
              <div key={key} className="flex items-center justify-between gap-2 bg-[var(--color-panel)] px-4 py-3 text-[12.5px]">
                <span className="text-[var(--color-text-secondary)]">{formatLabel(key)}</span>
                <span className={val === true ? 'font-semibold text-[var(--color-ok)]' : 'font-medium text-[var(--color-muted)]'}>
                  {val === true ? 'Supported' : 'Inactive'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}