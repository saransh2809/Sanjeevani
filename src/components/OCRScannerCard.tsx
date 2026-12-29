import { useEffect, useRef, useState } from 'react'
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'
import { AlertIcon, CheckIcon, CloseIcon, QrIcon, ShieldIcon } from './Icons'
import { LiveDocumentScanner, type CaptureOutcome } from './LiveDocumentScanner'

export interface OcrExtractedFields {
  name: string; first_name?: string; last_name?: string; hindi_name?: string; hindi_name_source?: string; dob: string; dob_estimated?: boolean; age: string; age_months?: string; age_days?: string; gender: string; mobile: string; village: string
  house_street?: string; gram_panchayat?: string; tehsil?: string; district?: string; state?: string; father_husband_name?: string
  aadhaar_last4: string; aadhaar_number?: string; masked_aadhaar: string; abha_id: string; abha_address: string
}

export interface OcrQuality {
  score: number | null
  level: string
  width?: number | null
  height?: number | null
  issues: string[]
}

export interface OcrScanResult {
  document_type: string
  id_source: 'manual' | 'ocr_aadhaar' | 'ocr_abha' | 'qr_scan'
  extracted_fields: OcrExtractedFields
  confidence?: number | null
  field_confidence?: Record<string, number>
  quality?: OcrQuality
  requires_staff_review?: boolean
  raw_text?: string
  languages_used?: string
  ocr_psm_used?: number
  hindi_ocr_available?: boolean
  engine_version?: string
  warnings: string[]
}

// Verhoeff checksum, as used by UIDAI for Aadhaar numbers — lets the typed
// Aadhaar option (below) reject a mistyped number immediately, the same way
// a misread QR would be caught server-side.
const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6], [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4], [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
]
const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2], [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
]

function isValidAadhaarNumber(digits: string): boolean {
  if (!/^\d{12}$/.test(digits)) return false
  let checksum = 0
  const reversed = digits.split('').reverse()
  for (let i = 0; i < reversed.length; i++) {
    checksum = VERHOEFF_D[checksum][VERHOEFF_P[i % 8][Number(reversed[i])]]
  }
  return checksum === 0
}

export function OCRScannerCard({ isHindi, onExtracted }: { isHindi: boolean; onExtracted: (r: OcrScanResult) => void }) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const scannerRef = useRef<Html5Qrcode | null>(null)
  const [ocrState, setOcrState] = useState<'checking' | 'ready' | 'offline' | 'missing'>('checking')
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [scanning, setScanning] = useState(false)
  const [qrActive, setQrActive] = useState(false)
  const [error, setError] = useState('')
  const [warnings, setWarnings] = useState<string[]>([])
  const [scannedDoc, setScannedDoc] = useState('')
  const [filledLabels, setFilledLabels] = useState<Array<{ label: string; conf?: number }>>([])
  const [scanConfidence, setScanConfidence] = useState<number | null>(null)
  const [scanQuality, setScanQuality] = useState<OcrQuality | null>(null)
  const [lastResult, setLastResult] = useState<OcrScanResult | null>(null)
  const [showDebug, setShowDebug] = useState(true)
  const [aadhaarInput, setAadhaarInput] = useState('')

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
      if (scannerRef.current?.isScanning) void scannerRef.current.stop().catch(() => {})
    }
  }, [previewUrl])

  const decodeQrViaBackend = async (rawQr: string): Promise<OcrScanResult> => {
    const res = await fetch('/api/ocr/decode-qr', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payload: rawQr }),
    })
    const data = await res.json().catch(() => null)
    if (!res.ok) throw new Error(typeof data?.detail === 'string' ? data.detail : 'Could not decode QR payload.')
    return data as OcrScanResult
  }


  const recordResult = (result: OcrScanResult) => {
    const f = result.extracted_fields
    const fc = result.field_confidence ?? {}
    const labels: Array<{ label: string; conf?: number }> = []
    if (f.name) labels.push({ label: 'Name', conf: fc.name })
    if (f.hindi_name) labels.push({ label: 'Hindi Name', conf: fc.hindi_name })
    if (f.dob) labels.push({ label: 'DOB', conf: fc.dob })
    if (f.age) labels.push({ label: f.dob_estimated ? 'Age (est.)' : 'Age', conf: fc.age })
    if (f.gender) labels.push({ label: 'Gender', conf: fc.gender })
    if (f.father_husband_name) labels.push({ label: 'Father/Husband', conf: fc.father_husband_name })
    if (f.house_street) labels.push({ label: 'Street', conf: fc.house_street })
    if (f.village) labels.push({ label: 'Village', conf: fc.village })
    if (f.gram_panchayat) labels.push({ label: 'PO/GP', conf: fc.gram_panchayat })
    if (f.tehsil) labels.push({ label: 'Tehsil', conf: fc.tehsil })
    if (f.district) labels.push({ label: 'District', conf: fc.district })
    if (f.state) labels.push({ label: 'State', conf: fc.state })
    if (f.mobile) labels.push({ label: 'Mobile', conf: fc.mobile })
    if (f.aadhaar_number) labels.push({ label: `Aadhaar ••••${f.aadhaar_number.slice(-4)} (checked for duplicates)` })
    else if (f.aadhaar_last4) labels.push({ label: `Aadhaar ••••${f.aadhaar_last4}`, conf: fc.aadhaar_last4 })
    if (f.abha_id) labels.push({ label: 'ABHA ID', conf: fc.abha_id })
    if (f.abha_address) labels.push({ label: 'ABHA Addr', conf: fc.abha_address })
    setFilledLabels(labels)
    setScanConfidence(typeof result.confidence === 'number' ? result.confidence : null)
    setScanQuality(result.quality ?? null)
    setLastResult(result)
    setScannedDoc(result.document_type)
    setWarnings(Array.isArray(result.warnings) ? result.warnings : [])
    onExtracted(result)
  }

  const stopQr = async () => {
    if (scannerRef.current?.isScanning) await scannerRef.current.stop().catch(() => {})
    setQrActive(false)
  }

  const scanFileDirect = async (targetFile: File): Promise<CaptureOutcome> => {
    setScanning(true); setError(''); setWarnings([]); setScannedDoc('')
    try {
      let qrDecodedText: string | null = null
      try {
        const qrScanner = new Html5Qrcode('kc-id-qr-file-hidden', {
          verbose: false,
          formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
          experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        })
        qrDecodedText = await qrScanner.scanFile(targetFile, false)
      } catch {
        qrDecodedText = null
      }

      if (qrDecodedText) {
        const result = await decodeQrViaBackend(qrDecodedText)
        recordResult(result)
        return { ok: true, ocrConfidence: typeof result.confidence === 'number' ? result.confidence : null, documentType: result.document_type }
      }

      if (ocrState !== 'ready') {
        throw new Error('No QR code detected in this frame, and OCR backend is unavailable.')
      }
      const fd = new FormData()
      fd.append('file', targetFile)
      fd.append('doc_type', 'auto')
      const res = await fetch('/api/ocr/scan', { method: 'POST', body: fd })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(typeof data?.detail === 'string' ? data.detail : 'Unable to scan card.')
      const ocrRes = data as OcrScanResult
      recordResult(ocrRes)
      return { ok: true, ocrConfidence: typeof ocrRes.confidence === 'number' ? ocrRes.confidence : null, documentType: ocrRes.document_type }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scan failed. Try holding steady or upload a photo.')
      return { ok: false }
    } finally {
      setScanning(false)
    }
  }

  const handleFileChange = (nextFile: File | null) => {
    setError(''); setWarnings([]); setScannedDoc('')
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    if (!nextFile) { setFile(null); setPreviewUrl(''); return }
    setFile(nextFile); setPreviewUrl(URL.createObjectURL(nextFile))
  }

  // Smart unified scan: ALWAYS tries QR decoding first, then falls back to Tesseract OCR!
  const handleSmartScan = async () => {
    if (!file) return
    await stopQr()
    await scanFileDirect(file)
  }

  // Third way to start registration: type the Aadhaar number by hand. This
  // feeds the same onExtracted path as a QR scan or OCR upload, so the rest
  // of the form fills in (what it can) and the duplicate-registration check
  // runs exactly the same way regardless of which of the three was used.
  const useTypedAadhaar = () => {
    setError('')
    if (!isValidAadhaarNumber(aadhaarInput)) {
      setError(isHindi ? 'कृपया 12 अंकों का सही आधार नंबर दर्ज करें।' : 'Please enter a valid 12-digit Aadhaar number.')
      return
    }
    recordResult({
      document_type: 'manual_aadhaar_entry',
      id_source: 'manual',
      extracted_fields: {
        name: '', dob: '', age: '', gender: '', mobile: '', village: '',
        aadhaar_last4: aadhaarInput.slice(-4), aadhaar_number: aadhaarInput,
        masked_aadhaar: `XXXX-XXXX-${aadhaarInput.slice(-4)}`, abha_id: '', abha_address: '',
      },
      warnings: [
        isHindi
          ? 'केवल आधार नंबर से UIDAI बिना e-KYC (OTP/बायोमेट्रिक) के नाम/जन्मतिथि/पता नहीं देता। ऑटो-फ़िल करने के लिए आधार QR स्कैन करें या कार्ड की फोटो अपलोड करें।'
          : 'UIDAI does not allow fetching name, DOB, or address from an Aadhaar number alone without e-KYC (OTP/biometric). To autofill details, scan the Aadhaar QR or upload a card photo.',
      ],
    })
  }

  return (
    <div className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <div id="kc-id-qr-file-hidden" className="hidden" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldIcon size={15} className="text-[var(--color-accent)]" />
          <h2 className="text-[13px] font-semibold text-[var(--color-text)]">
            {isHindi ? 'QR स्कैन करें, फ़ोटो अपलोड करें, या आधार नंबर टाइप करें' : 'Scan QR, Upload a Photo, or Type Aadhaar Number'}
          </h2>
        </div>
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-medium ${ocrState === 'ready' ? 'border-[var(--color-ok-border)] bg-[var(--color-ok-bg)] text-[var(--color-ok)]' : 'border-[var(--color-warn-border)] bg-[var(--color-warn-bg)] text-[var(--color-warn)]'}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${ocrState === 'ready' ? 'bg-[var(--color-ok)]' : 'bg-[var(--color-warn)]'}`} />
          {ocrState === 'ready' ? (isHindi ? 'OCR + QR तैयार' : 'OCR + QR Ready') : ocrState === 'offline' ? 'Backend Offline' : ocrState === 'missing' ? 'Tesseract Missing' : 'Checking…'}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!qrActive ? (
          <button
            type="button"
            onClick={() => { setError(''); setScannedDoc(''); setWarnings([]); setQrActive(true) }}
            className="inline-flex h-8 items-center gap-1.5 rounded-[7px] bg-[var(--color-accent)] px-3.5 text-xs font-semibold text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-strong)]"
          >
            <QrIcon size={13} />{isHindi ? 'ऑटो कैमरा स्कैन (QR / दस्तावेज़)' : 'Auto Scan (Camera)'}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setQrActive(false)}
            className="inline-flex h-8 items-center gap-1 rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3 text-xs font-medium"
          >
            <CloseIcon size={13} />{isHindi ? 'कैमरा बंद करें' : 'Close Scanner'}
          </button>
        )}

        <label className="inline-flex h-8 cursor-pointer items-center rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3 text-xs font-medium text-[var(--color-text)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]">
          <input ref={fileInputRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)} />
          {file ? (isHindi ? 'फोटो बदलें' : 'Change Image') : (isHindi ? 'आधार / QR फोटो अपलोड करें' : 'Upload Aadhaar / QR Image')}
        </label>

        {file && (
          <>
            <button type="button" onClick={() => void handleSmartScan()} disabled={scanning} className="inline-flex h-8 items-center rounded-[7px] bg-[var(--color-accent)] px-3.5 text-xs font-semibold text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-strong)] disabled:opacity-50">
              {scanning ? (isHindi ? 'स्कैन हो रहा है…' : 'Scanning…') : (isHindi ? 'स्कैन और ऑटो-फ़िल' : 'Scan & Autofill')}
            </button>
            <button type="button" onClick={() => { handleFileChange(null); if (fileInputRef.current) fileInputRef.current.value = '' }} className="h-8 rounded-[7px] border border-[var(--color-border)] bg-[var(--color-panel)] px-2.5 text-xs text-[var(--color-muted)]">
              {isHindi ? 'हटाएं' : 'Remove'}
            </button>
          </>
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-medium text-[var(--color-muted)]">{isHindi ? 'या' : 'Or'}</span>
        <input
          type="text"
          inputMode="numeric"
          maxLength={12}
          value={aadhaarInput}
          onChange={(e) => { setAadhaarInput(e.target.value.replace(/\D/g, '').slice(0, 12)); setError('') }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); useTypedAadhaar() } }}
          placeholder={isHindi ? '12 अंकों का आधार नंबर टाइप करें' : 'Type 12-digit Aadhaar number'}
          className="font-mono-num h-8 w-64 rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-2.5 text-xs text-[var(--color-text)] placeholder:text-[var(--color-muted)] focus:border-[var(--color-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/20"
        />
        <button
          type="button"
          onClick={useTypedAadhaar}
          disabled={aadhaarInput.length !== 12}
          className="inline-flex h-8 items-center gap-1.5 rounded-[7px] bg-[var(--color-accent)] px-3.5 text-xs font-semibold text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-strong)] disabled:opacity-50"
        >
          {isHindi ? 'आधार नंबर से पंजीकृत करें' : 'Register with this Aadhaar Number'}
        </button>
      </div>

      {qrActive && (
        <LiveDocumentScanner
          isHindi={isHindi}
          onCaptureFile={async (capturedFile, meta) => {
            handleFileChange(capturedFile)
            const outcome = await scanFileDirect(capturedFile)
            if (outcome.ok && meta.warped) {
              setWarnings((prev) =>
                prev.includes('Auto perspective-corrected from live camera.')
                  ? prev
                  : ['Auto perspective-corrected from live camera.', ...prev],
              )
            }
            return outcome
          }}
          onClose={() => setQrActive(false)}
        />
      )}

      {previewUrl && !qrActive && (
        <div className="mt-3 flex items-center gap-3 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-panel)] p-2">
          <img src={previewUrl} alt="Card preview" className="h-12 w-20 rounded-[5px] border border-[var(--color-border)] object-cover" />
          <p className="truncate text-xs text-[var(--color-text-secondary)]">{file?.name}</p>
        </div>
      )}

      {scannedDoc && (
        <div className={`mt-3 rounded-[7px] border px-3 py-2 text-xs ${scannedDoc === 'unknown' ? 'border-[var(--color-warn-border)] bg-[var(--color-warn-bg)] text-[var(--color-warn)]' : 'border-[var(--color-ok-border)] bg-[var(--color-ok-bg)] text-[var(--color-ok)]'}`}>
          <p className="flex items-center gap-1.5 font-semibold">
            {scannedDoc === 'unknown' ? <AlertIcon size={13} /> : <CheckIcon size={13} />}
            {scannedDoc === 'unknown'
              ? 'Could not read QR or text clearly — try a closer, well-lit crop of the card or QR.'
              : scannedDoc === 'manual_aadhaar_entry'
                ? (isHindi ? 'आधार नंबर दर्ज हो गया — नीचे शेष विवरण भरें।' : 'Aadhaar number recorded — fill in the remaining details below.')
                : `Scanned (${scannedDoc.toUpperCase()}) — review the pre-filled fields below.`}
          </p>
          {(scanQuality?.score != null || scanConfidence != null) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10.5px]">
              {scanQuality?.score != null && (
                <span className={`rounded-full border px-2 py-0.5 font-medium ${scanQuality.level === 'good' ? 'border-[var(--color-ok-border)] bg-[var(--color-panel)] text-[var(--color-ok)]' : scanQuality.level === 'fair' ? 'border-[var(--color-warn-border)] bg-[var(--color-warn-bg)] text-[var(--color-warn)]' : 'border-[var(--color-err-border)] bg-[var(--color-err-bg)] text-[var(--color-err)]'}`}>
                  Image Quality: {scanQuality.level.toUpperCase()} ({scanQuality.score}/100)
                </span>
              )}
              {scanConfidence != null && (
                <span className={`rounded-full border px-2 py-0.5 font-medium ${scanConfidence >= 80 ? 'border-[var(--color-ok-border)] bg-[var(--color-panel)] text-[var(--color-ok)]' : 'border-[var(--color-warn-border)] bg-[var(--color-warn-bg)] text-[var(--color-warn)]'}`}>
                  OCR Confidence: {scanConfidence}%
                </span>
              )}
            </div>
          )}
          {filledLabels.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {filledLabels.map((item) => {
                const low = typeof item.conf === 'number' && item.conf < 80
                return (
                  <span key={item.label} className={`rounded-full border px-2 py-0.5 text-[10.5px] font-medium ${low ? 'border-[var(--color-warn-border)] bg-[var(--color-warn-bg)] text-[var(--color-warn)]' : 'border-[var(--color-ok-border)] bg-[var(--color-panel)] text-[var(--color-ok)]'}`}>
                    {low ? '?' : '✓'} {item.label}{typeof item.conf === 'number' ? ` (${item.conf}%)` : ''}
                  </span>
                )
              })}
            </div>
          )}
          {warnings.length > 0 && <ul className="mt-1 list-disc pl-5 text-[11px] text-[var(--color-text-secondary)]">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
          {lastResult && (lastResult.raw_text !== undefined || lastResult.extracted_fields) && (
            <div className="mt-3 border-t border-[var(--color-border)] pt-2.5">
              <button
                type="button"
                onClick={() => setShowDebug((v) => !v)}
                className="text-[11px] font-semibold text-[var(--color-accent)] hover:underline"
              >
                {showDebug ? 'Hide' : 'Show'} OCR Debug View (Raw Text &amp; Mapped Fields)
              </button>
              {showDebug && (
                <div className="mt-2 grid grid-cols-1 gap-2.5 lg:grid-cols-2">
                  {/* Output 2: Raw OCR Text (Aadhaar masked) */}
                  <div className="rounded-[7px] border border-[var(--color-border)] bg-[var(--color-panel)] p-2.5">
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
                      <span className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--color-accent)]">
                        Raw OCR Text (Masked)
                      </span>
                      <span className="font-mono-num text-[10px] text-[var(--color-muted)]">
                        {[
                          lastResult.engine_version || 'tesseract',
                          lastResult.languages_used ? `lang=${lastResult.languages_used}` : '',
                          lastResult.ocr_psm_used ? `psm=${lastResult.ocr_psm_used}` : '',
                        ].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                    <pre className="font-mono-num max-h-40 overflow-auto whitespace-pre-wrap rounded-[5px] border border-[var(--color-border)] bg-[var(--color-surface)] p-2 text-[10.5px] leading-relaxed text-[var(--color-text)]">
                      {lastResult.raw_text || '(No raw OCR text — decoded directly from structured QR payload.)'}
                    </pre>
                  </div>

                  {/* Output 3: Final Mapped Registration Fields */}
                  <div className="rounded-[7px] border border-[var(--color-border)] bg-[var(--color-panel)] p-2.5">
                    <div className="mb-1.5 font-mono-num text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--color-accent)]">
                      Final Mapped Registration Fields
                    </div>
                    <dl className="grid grid-cols-[115px_1fr] gap-x-2 gap-y-1 text-[10.5px]">
                      {[
                        ['First Name', lastResult.extracted_fields.first_name || '—'],
                        ['Last Name', lastResult.extracted_fields.last_name || '—'],
                        ['Hindi Name', lastResult.extracted_fields.hindi_name ? `${lastResult.extracted_fields.hindi_name}${lastResult.extracted_fields.hindi_name_source ? ` (${lastResult.extracted_fields.hindi_name_source})` : ''}` : '—'],
                        ['DOB', lastResult.extracted_fields.dob || '—'],
                        ['Age', lastResult.extracted_fields.age || '—'],
                        ['Gender', lastResult.extracted_fields.gender || '—'],
                        ['Aadhaar Last 4', lastResult.extracted_fields.aadhaar_last4 ? `XXXX-XXXX-${lastResult.extracted_fields.aadhaar_last4}` : '—'],
                        ['Village', lastResult.extracted_fields.village || '—'],
                        ['District / State', [lastResult.extracted_fields.district, lastResult.extracted_fields.state].filter(Boolean).join(', ') || '—'],
                        ['Mobile', lastResult.extracted_fields.mobile || '—'],
                      ].map(([k, v]) => (
                        <div key={k} className="contents">
                          <dt className="font-medium text-[var(--color-muted)]">{k}</dt>
                          <dd className="font-mono-num break-words text-[var(--color-text)]">{v}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </div>
              )}
            </div>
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