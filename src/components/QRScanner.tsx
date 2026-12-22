import { useEffect, useRef, useState } from 'react'
import { Html5Qrcode } from 'html5-qrcode'

interface QRScannerProps {
  onPatientFound: (patient: any) => void
  onClose: () => void
}

const API = '/api'
const QR_PREFIX = 'KIOSKSCONNECT-DEMO:'

export function QRScanner({
  onPatientFound,
  onClose,
}: QRScannerProps) {
  const scannerRef = useRef<Html5Qrcode | null>(null)
  const processingRef = useRef(false)

  const [starting, setStarting] = useState(true)
  const [message, setMessage] = useState('Starting camera...')
  const [error, setError] = useState('')

  useEffect(() => {
    let mounted = true

    const scanner = new Html5Qrcode('kiosksconnect-qr-reader')
    scannerRef.current = scanner

    const startScanner = async () => {
      try {
        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 250, height: 250 },
            aspectRatio: 1,
          },
          async (decodedText) => {
            if (processingRef.current) return

            processingRef.current = true

            try {
              if (!decodedText.startsWith(QR_PREFIX)) {
                throw new Error('This is not a valid KiosksConnect patient QR code.')
              }

              const patientId = decodedText.slice(QR_PREFIX.length).trim()

              if (!patientId || patientId.length > 100) {
                throw new Error('Invalid patient identifier.')
              }

              setMessage('Finding patient record...')

              await scanner.stop()

              const response = await fetch(
                `${API}/patients/${encodeURIComponent(patientId)}`
              )

              if (response.status === 404) {
                throw new Error('No patient record found for this QR code.')
              }

              if (!response.ok) {
                throw new Error('Unable to retrieve patient record.')
              }

              const patient = await response.json()

              if (mounted) {
                onPatientFound(patient)
              }
            } catch (err) {
              processingRef.current = false

              if (mounted) {
                setError(
                  err instanceof Error
                    ? err.message
                    : 'Unable to scan this QR code.'
                )
                setMessage('Please try again.')
              }
            }
          },
          () => {
            // Ignore temporary camera decoding failures.
          },
        )

        if (mounted) {
          setStarting(false)
          setMessage('Camera ready. Place the QR code inside the frame.')
        }
      } catch (err) {
        if (mounted) {
          setStarting(false)
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to access the camera.'
          )
        }
      }
    }

    void startScanner()

    return () => {
      mounted = false

      if (scannerRef.current?.isScanning) {
        void scannerRef.current.stop().catch(console.error)
      }
    }
  }, [onPatientFound])

  const closeScanner = async () => {
    const scanner = scannerRef.current

    if (scanner?.isScanning) {
      try {
        await scanner.stop()
      } catch (err) {
        console.error('Scanner stop failed:', err)
      }
    }

    onClose()
  }

  return (
    <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-7">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
            KiosksConnect
          </p>
          <h2 className="mt-2 text-xl font-bold text-slate-800">
            Scan Patient QR Code
          </h2>
        </div>

        <button
          type="button"
          onClick={() => void closeScanner()}
          className="rounded-lg border px-4 py-2 text-sm font-semibold"
        >
          Close
        </button>
      </div>

      <p className="mt-3 text-sm text-slate-500">
        Position the patient's demo QR code inside the scanning frame.
      </p>

      <div className="mx-auto mt-5 max-w-sm overflow-hidden rounded-xl border bg-slate-950 p-2">
        <div id="kiosksconnect-qr-reader" className="w-full" />
      </div>

      <p role="status" className="mt-4 text-center text-sm font-medium text-slate-600">
        {starting ? 'Starting camera...' : message}
      </p>

      {error && (
        <div className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <p className="mt-3 text-center text-xs text-slate-400">
        Camera access requires your permission. Use demo QR codes only.
      </p>
    </section>
  )
}

export default QRScanner