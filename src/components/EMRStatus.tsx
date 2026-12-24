import type { LiveSystemStatus } from '../hooks/useSystemStatus'

export function EMRStatus({ status }: { status: LiveSystemStatus }) {
  const dotClass = status.loading ? 'bg-[var(--color-warn)]' : status.backend ? 'bg-[var(--color-ok)]' : 'bg-[var(--color-err)]'
  const label = status.loading ? 'Checking API' : status.backend ? 'API Online' : 'API Offline'

  return (
    <span
      title={status.bahmniMessage}
      className="hidden items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--color-text-secondary)] sm:inline-flex"
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
      <span>{label}</span>
    </span>
  )
}