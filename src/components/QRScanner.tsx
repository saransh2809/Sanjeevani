import { useEffect, useRef, useState } from 'react'
import { Html5Qrcode } from 'html5-qrcode'
import { AlertIcon, CloseIcon } from './Icons'

interface QRScannerProps {
  onPatientFound: (patient: Record<string, unknown>) => void
  onClose: () => void
}

const QR_PREFIX = 'KIOSKSCONNECT-DEMO:'

export function QRScanner({ onPatientFound, onClose }: QRScannerProps) {
  const scannerRef = useRef<Html5Qrcode | null>(null)
  const processingRef = useRef(false)
  const [starting, setStarting] = useState(true)
  const [message, setMessage] = useState('Starting camera…')
  const [error, setError] = useState('')

  useEffect(() => {
    let mounted = true
    const scanner = new Html5Qrcode('kiosksconnect-qr-reader')
    scannerRef.current = scanner

    const start = async () => {
      try {
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 240 }, aspectRatio: 1 },
          async (decodedText) => {
            if (processingRef.current) return
            processingRef.current = true
            try {
              const trimmed = decodedText.trim()
              const patientId = trimmed.startsWith(QR_PREFIX) ? trimmed.slice(QR_PREFIX.length).trim() : trimmed
              if (!patientId || patientId.length > 100) throw new Error('Invalid patient identifier.')
              setMessage('Finding patient record…')
              await scanner.stop()
              const res = await fetch(`/api/patients/${encodeURIComponent(patientId)}`)
              if (res.status === 404) throw new Error('No patient record found for this QR code.')
              if (!res.ok) throw new Error('Unable to retrieve patient record.')
              const patient = await res.json()
              if (mounted) onPatientFound(patient)
            } catch (err) {
              processingRef.current = false
              if (mounted) {
                setError(err instanceof Error ? err.message : 'Unable to scan QR code.')
                setMessage('Please try again.')
              }
            }
          },
          () => {},
        )
        if (mounted) { setStarting(false); setMessage('Place the patient QR code or barcode inside the frame.') }
      } catch (err) {
        if (mounted) { setStarting(false); setError(err instanceof Error ? err.message : 'Unable to access camera.') }
      }
    }

    void start()
    return () => {
      mounted = false
      if (scannerRef.current?.isScanning) void scannerRef.current.stop().catch(console.error)
    }
  }, [onPatientFound])

  const closeScanner = async () => {
    if (scannerRef.current?.isScanning) await scannerRef.current.stop().catch(console.error)
    onClose()
  }

  return (
    <section className="overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-panel)]">
      <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-3.5">
        <div>
          <h2 className="text-sm font-semibold text-[var(--color-text)]">Scan Patient QR / Barcode</h2>
          <p className="text-xs text-[var(--color-muted)]">Supports QR codes and barcodes · camera permission required</p>
        </div>
        <button type="button" onClick={() => void closeScanner()} className="inline-flex h-8 items-center gap-1 rounded-[6px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3 text-xs font-medium text-[var(--color-text)] hover:bg-[var(--color-surface)]">
          <CloseIcon size={13} /> Close
        </button>
      </div>
      <div className="p-5">
        <div className="mx-auto max-w-xs overflow-hidden rounded-[8px] border border-[var(--color-border)] bg-[#0b1116] p-2">
          <div id="kiosksconnect-qr-reader" className="w-full" />
        </div>
        <p role="status" className="mt-3 text-center text-xs font-medium text-[var(--color-text-secondary)]">
          {starting ? 'Starting camera…' : message}
        </p>
        {error && (
          <div role="alert" className="mx-auto mt-3 flex max-w-sm items-center gap-2 rounded-[7px] border border-[var(--color-err-border)] bg-[var(--color-err-bg)] px-3 py-2 text-xs text-[var(--color-err)]">
            <AlertIcon size={14} className="shrink-0" /><span>{error}</span>
          </div>
        )}
      </div>
    </section>
  )
}

export default QRScanner