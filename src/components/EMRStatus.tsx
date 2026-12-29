import type { LiveSystemStatus } from '../hooks/useSystemStatus'

function StatusDot({ label, state, title }: { label: string; state: 'ok' | 'warn' | 'err'; title: string }) {
  const dot =
    state === 'ok'
      ? 'bg-[var(--color-ok)]'
      : state === 'warn'
        ? 'bg-[var(--color-warn)]'
        : 'bg-[var(--color-err)]'
  return (
    <span
      title={title}
      className="inline-flex items-center gap-1.5 whitespace-nowrap text-[11.5px] font-medium text-[var(--color-text-secondary)]"
    >
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      <span>{label}</span>
    </span>
  )
}

export function EMRStatus({ status }: { status: LiveSystemStatus }) {
  const apiState: 'ok' | 'warn' | 'err' = status.loading ? 'warn' : status.backend ? 'ok' : 'err'
  const apiTitle = status.loading ? 'Checking API…' : status.backend ? 'API: Online' : 'API: Offline'

  const bahmniState: 'ok' | 'warn' | 'err' = status.loading
    ? 'warn'
    : status.bahmniConnected
      ? 'ok'
      : status.bahmniConfigured
        ? 'err'
        : 'warn'
  const bahmniLabel = status.bahmniConnected ? 'Bahmni' : status.bahmniConfigured ? 'Bahmni' : 'Bahmni'
  const bahmniTitle = status.loading
    ? 'Checking Bahmni…'
    : status.bahmniConnected
      ? 'Bahmni: Connected'
      : status.bahmniConfigured
        ? `Bahmni: Disconnected — ${status.bahmniMessage}`
        : `Bahmni: Standby / Not Configured — ${status.bahmniMessage}`

  const ocrState: 'ok' | 'warn' | 'err' = status.loading || status.ocrAvailable === null
    ? 'warn'
    : status.ocrAvailable
      ? 'ok'
      : 'err'
  const ocrTitle = status.loading
    ? 'Checking OCR…'
    : status.ocrAvailable
      ? `OCR: Ready — ${status.ocrMessage}`
      : `OCR: Unavailable — ${status.ocrMessage}`

  return (
    <div
      aria-label="Live system connectivity"
      className="hidden items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 xl:inline-flex"
    >
      <StatusDot label="API" state={apiState} title={apiTitle} />
      <span className="h-3 w-px bg-[var(--color-border)]" aria-hidden="true" />
      <StatusDot label={bahmniLabel} state={bahmniState} title={bahmniTitle} />
      <span className="h-3 w-px bg-[var(--color-border)]" aria-hidden="true" />
      <StatusDot label="OCR" state={ocrState} title={ocrTitle} />
    </div>
  )
}
