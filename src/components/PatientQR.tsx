import { QRCodeSVG } from 'qrcode.react'

interface PatientQRProps {
  patientId: string
}

export function PatientQR({ patientId }: PatientQRProps) {
  if (!patientId) return null

  const qrValue = `KIOSKSCONNECT-DEMO:${patientId}`

  return (
    <section className="mt-6 rounded-2xl border border-teal-100 bg-white p-6 text-center shadow-sm">
      <div className="mb-3">
        <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-teal-700">
          Digital Patient Identity
        </span>
      </div>

      <h3 className="text-xl font-bold text-slate-800">
        Patient QR Code
      </h3>

      <p className="mt-2 text-sm text-slate-500">
        Scan this code to identify the demo patient.
      </p>

      <div className="mx-auto mt-5 inline-block rounded-xl border bg-white p-4">
        <QRCodeSVG
          value={qrValue}
          size={190}
          level="H"
          includeMargin
        />
      </div>

      <p className="mt-4 break-all text-sm font-semibold text-slate-700">
        {patientId}
      </p>

      <p className="mt-2 text-xs text-slate-400">
        Demo identifier only. No personal information is encoded.
      </p>

      <button
        type="button"
        onClick={() => window.print()}
        className="mt-5 rounded-xl bg-teal-700 px-6 py-3 font-semibold text-white hover:bg-teal-800"
      >
        Print QR Code
      </button>
    </section>
  )
}