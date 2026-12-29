import { QRCodeSVG } from 'qrcode.react'

interface PatientQRProps {
  patientId: string
  name?: string
  age?: number
  gender?: string
  mobile?: string
  village?: string
  abhaId?: string
  aadhaarLast4?: string
}

export function PatientQR({ patientId, name, age, gender, mobile, village, abhaId, aadhaarLast4 }: PatientQRProps) {
  if (!patientId) return null
  const qrValue = `KIOSKSCONNECT-DEMO:${patientId}`
  const issuedAt = new Date().toLocaleString([], {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

  return (
    <div className="print-slip rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <div className="mb-3 hidden items-center justify-between border-b border-[var(--color-border)] pb-2 print:flex">
        <div>
          <p className="text-sm font-bold text-black">KiosksConnect · Sanjeevani Health Network</p>
          <p className="text-[11px] text-neutral-600">Patient Check-In Slip (Demo Prototype)</p>
        </div>
        <p className="font-mono-num text-[11px] text-neutral-600">{issuedAt}</p>
      </div>

      <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:justify-between sm:text-left">
        <div className="flex min-w-0 flex-col items-center gap-4 sm:flex-row">
          <div className="shrink-0 rounded-[8px] border border-[var(--color-border)] bg-white p-2">
            <QRCodeSVG value={qrValue} size={96} level="H" includeMargin={false} />
          </div>
          <div className="space-y-1">
            <p className="font-mono-num text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--color-accent)]">
              Digital Patient Slip
            </p>
            <p className="text-sm font-semibold text-[var(--color-text)]">
              {name || 'Scan for quick check-in'}
            </p>
            {(age != null || gender || village) && (
              <p className="text-xs capitalize text-[var(--color-text-secondary)]">
                {[age != null ? `${age} yrs` : null, gender || null, village || null].filter(Boolean).join(' · ')}
              </p>
            )}
            {mobile && (
              <p className="font-mono-num text-[11.5px] text-[var(--color-text-secondary)]">
                Mobile: {mobile}
              </p>
            )}
            <p className="font-mono-num whitespace-nowrap text-[10.5px] text-[var(--color-muted)]">
              ID: {patientId}
            </p>
            {(abhaId || aadhaarLast4) && (
              <p className="font-mono-num text-[11px] text-[var(--color-text-secondary)]">
                {[abhaId ? `ABHA: ${abhaId}` : null, aadhaarLast4 ? `Aadhaar: XXXX-XXXX-${aadhaarLast4}` : null].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="no-print h-9 shrink-0 rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-4 text-xs font-semibold text-[var(--color-text)] transition-colors hover:bg-[var(--color-bg)]"
        >
          Print Slip
        </button>
      </div>

      <p className="mt-3 hidden border-t border-[var(--color-border)] pt-2 text-[10px] text-neutral-500 print:block">
        Bring this slip to the clinic counter. QR encodes only the patient identifier.
      </p>
    </div>
  )
}