import { useEffect, useRef, useState } from 'react'
import { Html5Qrcode } from 'html5-qrcode'
import { AlertIcon, CheckIcon, CloseIcon, QrIcon, ShieldIcon } from './Icons'

export interface OcrExtractedFields {
  name: string
  dob: string
  age: string
  gender: string
  mobile: string
  village: string
  district?: string
  state?: string
  aadhaar_last4: string
  masked_aadhaar: string
  abha_id: string
  abha_address: string
}

export interface OcrScanResult {
  document_type: string
  id_source: 'manual' | 'ocr_aadhaar' | 'ocr_abha' | 'qr_scan'
  extracted_fields: OcrExtractedFields
  warnings: string[]
}

interface OCRScannerCardProps {
  isHindi: boolean
  onExtracted: (result: OcrScanResult) => void
}

type ScanMode = 'ocr' | 'qr'

function formatAbha(digits: string): string {
  const d = digits.replace(/\D/g, '').slice(0, 14)
  return [d.slice(0, 2), d.slice(2, 6), d.slice(6, 10), d.slice(10, 14)].filter(Boolean).join('-')
}

function parseQrText(text: string): OcrScanResult {
  const raw = text.trim()
  const fields: OcrExtractedFields = {
    name: '', dob: '', age: '', gender: '', mobile: '', village: '',
    district: '', state: '', aadhaar_last4: '', masked_aadhaar: '', abha_id: '', abha_address: '',
  }
  const warnings: string[] = []

  // 1. JSON (common for ABHA QR)
  if (raw.startsWith('{')) {
    try {
      const obj = JSON.parse(raw) as Record<string, unknown>
      fields.name = String(obj.name ?? obj.fullName ?? '').trim()
      const hidn = String(obj.hidn ?? obj.abhaNumber ?? obj.abha_id ?? '').replace(/\D/g, '')
      if (hidn.length >= 14) fields.abha_id = formatAbha(hidn)
      fields.abha_address = String(obj.hid ?? obj.phrAddress ?? obj.abhaAddress ?? '').trim()
      const g = String(obj.gender ?? '').toLowerCase()
      fields.gender = g.startsWith('f') ? 'female' : g.startsWith('m') ? 'male' : g ? 'other' : ''
      fields.dob = String(obj.dob ?? '').trim()
      fields.mobile = String(obj.mobile ?? '').replace(/\D/g, '').slice(0, 10)
      fields.village = String(obj.village ?? obj.address ?? '').trim()
      fields.district = String(obj.dist ?? obj.district ?? '').trim()
      fields.state = String(obj.state ?? '').trim()
      return { document_type: 'abha_qr', id_source: 'qr_scan', extracted_fields: fields, warnings }
    } catch {
      // Fall through to XML/text parsing
    }
  }

  // 2. Aadhaar XML QR (<PrintLetterBarcodeData ... />)
  if (raw.includes('<') && /uid=/i.test(raw)) {
    const attr = (k: string) => new RegExp(`${k}="([^"]*)"`, 'i').exec(raw)?.[1]?.trim() ?? ''
    const uid = attr('uid').replace(/\D/g, '')
    if (uid.length >= 4) {
      fields.aadhaar_last4 = uid.slice(-4)
      fields.masked_aadhaar = `XXXX-XXXX-${fields.aadhaar_last4}`
      warnings.push('Aadhaar masked to last 4 digits.')
    }
    fields.name = attr('name')
    const g = attr('gender').toLowerCase()
    fields.gender = g.startsWith('f') ? 'female' : g.startsWith('m') ? 'male' : g ? 'other' : ''
    fields.dob = attr('dob') || (attr('yob') ? `${attr('yob')}-01-01` : '')
    fields.village = attr('vtc') || attr('loc')
    fields.district = attr('dist')
    fields.state = attr('state')
    return { document_type: 'aadhaar_qr', id_source: 'qr_scan', extracted_fields: fields, warnings }
  }

  // 3. Fallback: plain text / ABHA ID or Aadhaar number
  const abhaMatch = raw.match(/\b(\d{2})[\s\-]?(\d{4})[\s\-]?(\d{4})[\s\-]?(\d{4})\b/)
  if (abhaMatch) fields.abha_id = `${abhaMatch[1]}-${abhaMatch[2]}-${abhaMatch[3]}-${abhaMatch[4]}`
  const addrMatch = raw.match(/([a-zA-Z0-9._\-]{3,60}@(?:abdm|sbx|ndhm))/i)
  if (addrMatch) fields.abha_address = addrMatch[1].toLowerCase()
  const aadhaarMatch = raw.match(/(?<!\d)\d{4}[\s\-]?\d{4}[\s\-]?(\d{4})(?!\d)/)
  if (!abhaMatch && aadhaarMatch) {
    fields.aadhaar_last4 = aadhaarMatch[1]
    fields.masked_aadhaar = `XXXX-XXXX-${aadhaarMatch[1]}`
    warnings.push('Aadhaar masked to last 4 digits.')
  }
  return { document_type: 'qr', id_source: 'qr_scan', extracted_fields: fields, warnings }
}

export function OCRScannerCard({ isHindi, onExtracted }: OCRScannerCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const scannerRef = useRef<Html5Qrcode | null>(null)
  const [mode, setMode] = useState<ScanMode>('ocr')
  const [ocrState, setOcrState] = useState<'checking' | 'ready' | 'offline' | 'missing'>('checking')
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [scanning, setScanning] = useState(false)
  const [qrActive, setQrActive] = useState(false)
  const [error, setError] = useState('')
  const [warnings, setWarnings] = useState<string[]>([])
  const [scannedDoc, setScannedDoc] = useState('')

  useEffect(() => {
    fetch('/api/ocr/status')
      .then(async (r) => {
        if (!r.ok) { setOcrState('offline'); return }
        const d = await r.json()
        setOcrState(d?.available ? 'ready' : 'missing')
      })
      .catch(() => setOcrState('offline'))
  }, [])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
      if (scannerRef.current?.isScanning) {
        void scannerRef.current.stop().catch(() => {})
      }
    }
  }, [previewUrl])

  const stopQr = async () => {
    if (scannerRef.current?.isScanning) {
      await scannerRef.current.stop().catch(() => {})
    }
    setQrActive(false)
  }

  const startQr = async () => {
    setError('')
    setScannedDoc('')
    setWarnings([])
    setQrActive(true)
    setTimeout(async () => {
      try {
        const scanner = new Html5Qrcode('kc-id-qr-reader')
        scannerRef.current = scanner
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 }, aspectRatio: 1 },
          async (decoded) => {
            await stopQr()
            const parsed = parseQrText(decoded)
            setScannedDoc(parsed.document_type)
            setWarnings(parsed.warnings)
            onExtracted(parsed)
          },
          () => {},
        )
      } catch (err) {
        setQrActive(false)
        setError(err instanceof Error ? err.message : 'Unable to access camera for QR scan.')
      }
    }, 100)
  }

  const handleFileChange = (nextFile: File | null) => {
    setError(''); setWarnings([]); setScannedDoc('')
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    if (!nextFile) { setFile(null); setPreviewUrl(''); return }
    setFile(nextFile)
    setPreviewUrl(URL.createObjectURL(nextFile))
  }

  const handleOcrScan = async () => {
    if (!file) return
    setScanning(true); setError(''); setWarnings([]); setScannedDoc('')
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('doc_type', 'auto')
      const res = await fetch('/api/ocr/scan', { method: 'POST', body: fd })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(typeof data?.detail === 'string' ? data.detail : 'Unable to scan card.')
      const result = data as OcrScanResult
      setScannedDoc(result.document_type)
      setWarnings(Array.isArray(result.warnings) ? result.warnings : [])
      onExtracted(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OCR scan failed.')
    } finally {
      setScanning(false)
    }
  }

  return (
    <div className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldIcon size={15} className="text-[var(--color-accent)]" />
          <h2 className="text-[13px] font-semibold text-[var(--color-text)]">
            {isHindi ? 'QR या आधार / ABHA स्कैन करें' : 'Scan QR or Aadhaar / ABHA'}
          </h2>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-medium ${
            ocrState === 'ready'
              ? 'border-[var(--color-ok-border)] bg-[var(--color-ok-bg)] text-[var(--color-ok)]'
              : 'border-[var(--color-warn-border)] bg-[var(--color-warn-bg)] text-[var(--color-warn)]'
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${ocrState === 'ready' ? 'bg-[var(--color-ok)]' : 'bg-[var(--color-warn)]'}`} />
          {ocrState === 'ready'
            ? (isHindi ? 'OCR तैयार' : 'OCR Ready')
            : ocrState === 'offline'
              ? 'Backend Offline'
              : ocrState === 'missing'
                ? 'Tesseract Missing'
                : 'Checking…'}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="inline-flex overflow-hidden rounded-[7px] border border-[var(--color-border)] bg-[var(--color-panel)]">
          <button
            type="button"
            onClick={() => { void stopQr(); setMode('ocr') }}
            aria-pressed={mode === 'ocr'}
            className={`h-8 border-r border-[var(--color-border)] px-3 text-xs ${mode === 'ocr' ? 'bg-[var(--color-accent-soft)] font-semibold text-[var(--color-accent)]' : 'font-medium text-[var(--color-text-secondary)]'}`}
          >
            {isHindi ? 'आधार / ABHA (OCR)' : 'Aadhaar / ABHA (OCR)'}
          </button>
          <button
            type="button"
            onClick={() => setMode('qr')}
            aria-pressed={mode === 'qr'}
            className={`inline-flex h-8 items-center gap-1.5 px-3 text-xs ${mode === 'qr' ? 'bg-[var(--color-accent-soft)] font-semibold text-[var(--color-accent)]' : 'font-medium text-[var(--color-text-secondary)]'}`}
          >
            <QrIcon size={13} />
            {isHindi ? 'QR स्कैन करें' : 'Scan QR'}
          </button>
        </div>

        {mode === 'ocr' ? (
          <>
            <label className="inline-flex h-8 cursor-pointer items-center rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3 text-xs font-medium text-[var(--color-text)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
              />
              {file ? (isHindi ? 'फोटो बदलें' : 'Change Card Image') : (isHindi ? 'आधार / कार्ड चुनें' : 'Upload Aadhaar / Card')}
            </label>
            {file && (
              <>
                <button
                  type="button"
                  onClick={() => void handleOcrScan()}
                  disabled={scanning || ocrState !== 'ready'}
                  className="inline-flex h-8 items-center rounded-[7px] bg-[var(--color-accent)] px-3.5 text-xs font-semibold text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-strong)] disabled:opacity-50"
                >
                  {scanning ? (isHindi ? 'स्कैन जारी…' : 'Scanning…') : (isHindi ? 'स्कैन करें' : 'Scan & Autofill')}
                </button>
                <button
                  type="button"
                  onClick={() => { handleFileChange(null); if (fileInputRef.current) fileInputRef.current.value = '' }}
                  className="h-8 rounded-[7px] border border-[var(--color-border)] bg-[var(--color-panel)] px-2.5 text-xs text-[var(--color-muted)] hover:text-[var(--color-text)]"
                >
                  {isHindi ? 'हटाएं' : 'Remove'}
                </button>
              </>
            )}
          </>
        ) : (
          !qrActive ? (
            <button
              type="button"
              onClick={() => void startQr()}
              className="inline-flex h-8 items-center gap-1.5 rounded-[7px] bg-[var(--color-accent)] px-3.5 text-xs font-semibold text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-strong)]"
            >
              <QrIcon size={13} /> {isHindi ? 'कैमरा शुरू करें' : 'Start QR Camera'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void stopQr()}
              className="inline-flex h-8 items-center gap-1 rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3 text-xs font-medium"
            >
              <CloseIcon size={13} /> {isHindi ? 'बंद करें' : 'Stop Camera'}
            </button>
          )
        )}
      </div>

      {mode === 'qr' && qrActive && (
        <div className="mx-auto mt-3 max-w-xs overflow-hidden rounded-[8px] border border-[var(--color-border)] bg-[#0b1116] p-2">
          <div id="kc-id-qr-reader" className="w-full" />
        </div>
      )}

      {mode === 'ocr' && previewUrl && (
        <div className="mt-3 flex items-center gap-3 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-panel)] p-2">
          <img src={previewUrl} alt="Card preview" className="h-12 w-20 rounded-[5px] border border-[var(--color-border)] object-cover" />
          <p className="truncate text-xs text-[var(--color-text-secondary)]">{file?.name}</p>
        </div>
      )}

      {scannedDoc && (
        <div className="mt-3 rounded-[7px] border border-[var(--color-ok-border)] bg-[var(--color-ok-bg)] px-3 py-2 text-xs text-[var(--color-ok)]">
          <p className="flex items-center gap-1.5 font-semibold"><CheckIcon size={13} /> Scanned ({scannedDoc.toUpperCase()})</p>
          {warnings.length > 0 && (
            <ul className="mt-1 list-disc pl-5 text-[11px] text-[var(--color-text-secondary)]">
              {warnings.map((w) => <li key={w}>{w}</li>)}
            </ul>
          )}
        </div>
      )}

      {error && (
        <div role="alert" className="mt-3 flex items-start gap-2 rounded-[7px] border border-[var(--color-err-border)] bg-[var(--color-err-bg)] px-3 py-2 text-xs text-[var(--color-err)]">
          <AlertIcon size={14} className="mt-0.5 shrink-0" /><span>{error}</span>
        </div>
      )}
    </div>
  )
}