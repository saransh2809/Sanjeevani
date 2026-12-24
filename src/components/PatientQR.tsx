import { QRCodeSVG } from 'qrcode.react'

export function PatientQR({ patientId }: { patientId: string }) {
  if (!patientId) return null
  const qrValue = `KIOSKSCONNECT-DEMO:${patientId}`

  return (
    <div className="flex flex-col items-center gap-3 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-center sm:flex-row sm:justify-between sm:text-left">
      <div className="flex flex-col items-center gap-3 sm:flex-row">
        <div className="rounded-[8px] border border-[var(--color-border)] bg-white p-2">
          <QRCodeSVG value={qrValue} size={92} level="H" includeMargin={false} />
        </div>
        <div>
          <p className="font-mono-num text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--color-accent)]">Digital Patient QR</p>
          <p className="mt-0.5 text-sm font-semibold text-[var(--color-text)]">Scan for quick check-in</p>
          <p className="font-mono-num mt-0.5 break-all text-[11px] text-[var(--color-muted)]">{patientId}</p>
        </div>
      </div>
      <button type="button" onClick={() => window.print()} className="no-print h-9 shrink-0 rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-4 text-xs font-semibold text-[var(--color-text)] hover:bg-[var(--color-bg)]">
        Print QR Card
      </button>
    </div>
  )
}