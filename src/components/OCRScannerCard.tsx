import { useEffect, useRef, useState } from 'react'
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'
import { AlertIcon, CheckIcon, CloseIcon, QrIcon, ShieldIcon } from './Icons'

export interface OcrExtractedFields {
  name: string; hindi_name?: string; dob: string; dob_estimated?: boolean; age: string; age_months?: string; age_days?: string; gender: string; mobile: string; village: string
  house_street?: string; gram_panchayat?: string; tehsil?: string; district?: string; state?: string; father_husband_name?: string
  aadhaar_last4: string; masked_aadhaar: string; abha_id: string; abha_address: string
}

export interface OcrScanResult {
  document_type: string
  id_source: 'manual' | 'ocr_aadhaar' | 'ocr_abha' | 'qr_scan'
  extracted_fields: OcrExtractedFields
  warnings: string[]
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
  const [filledLabels, setFilledLabels] = useState<string[]>([])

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
    const labels: string[] = []
    if (f.name) labels.push('Name')
    if (f.hindi_name) labels.push('Hindi Name')
    if (f.dob) labels.push('DOB')
    if (f.age) labels.push(f.dob_estimated ? 'Age (est.)' : 'Age')
    if (f.gender) labels.push('Gender')
    if (f.father_husband_name) labels.push('Father/Husband')
    if (f.house_street) labels.push('Street')
    if (f.village) labels.push('Village')
    if (f.gram_panchayat) labels.push('PO/GP')
    if (f.tehsil) labels.push('Tehsil')
    if (f.district) labels.push('District')
    if (f.state) labels.push('State')
    if (f.mobile) labels.push('Mobile')
    if (f.aadhaar_last4) labels.push(`Aadhaar ••••${f.aadhaar_last4}`)
    if (f.abha_id) labels.push('ABHA ID')
    if (f.abha_address) labels.push('ABHA Addr')
    setFilledLabels(labels)
    setScannedDoc(result.document_type)
    setWarnings(Array.isArray(result.warnings) ? result.warnings : [])
    onExtracted(result)
  }

  const stopQr = async () => {
    if (scannerRef.current?.isScanning) await scannerRef.current.stop().catch(() => {})
    setQrActive(false)
  }

  const startQr = async () => {
    setError(''); setScannedDoc(''); setWarnings([]); setQrActive(true)
    setTimeout(async () => {
      try {
        const scanner = new Html5Qrcode('kc-id-qr-reader', {
          verbose: false,
          formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
          experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        })
        scannerRef.current = scanner
        const onDecoded = async (decoded: string) => {
          await stopQr()
          try {
            const result = await decodeQrViaBackend(decoded)
            recordResult(result)
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to parse scanned QR.')
          }
        }
        const config = {
          fps: 10,
          disableFlip: false,
          videoConstraints: {
            facingMode: 'environment',
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        }
        try {
          await scanner.start({ facingMode: 'environment' }, config, onDecoded, () => {})
        } catch {
          const cams = await Html5Qrcode.getCameras()
          if (!cams.length) throw new Error('No camera found. Use "Upload Aadhaar / QR" instead.')
          await scanner.start(
            cams[0].id,
            {
              fps: 10,
              disableFlip: false,
              videoConstraints: {
                deviceId: { exact: cams[0].id },
                width: { ideal: 1920 },
                height: { ideal: 1080 },
              },
            },
            onDecoded,
            () => {},
          )
        }
      } catch (err) {
        setQrActive(false)
        setError(err instanceof Error ? err.message : 'Unable to start camera. Use "Upload Aadhaar / QR".')
      }
    }, 100)
  }

  const scanFileDirect = async (targetFile: File) => {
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
        return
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
      recordResult(data as OcrScanResult)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scan failed. Try holding steady or upload a photo.')
    } finally {
      setScanning(false)
    }
  }

  const captureFrameAndScan = async () => {
    const video = document.querySelector('#kc-id-qr-reader video') as HTMLVideoElement | null
    if (!video || !video.videoWidth || !video.videoHeight) {
      setError('Camera frame not ready yet. Wait a second and try again.')
      return
    }
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      setError('Unable to capture camera frame.')
      return
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) {
      setError('Could not capture image from camera.')
      return
    }
    const captured = new File([blob], 'camera-capture.png', { type: 'image/png' })
    await stopQr()
    handleFileChange(captured)
    await scanFileDirect(captured)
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

  return (
    <div className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <div id="kc-id-qr-file-hidden" className="hidden" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldIcon size={15} className="text-[var(--color-accent)]" />
          <h2 className="text-[13px] font-semibold text-[var(--color-text)]">
            {isHindi ? 'QR या आधार / ABHA स्कैन करें' : 'Scan QR or Aadhaar / ABHA'}
          </h2>
        </div>
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-medium ${ocrState === 'ready' ? 'border-[var(--color-ok-border)] bg-[var(--color-ok-bg)] text-[var(--color-ok)]' : 'border-[var(--color-warn-border)] bg-[var(--color-warn-bg)] text-[var(--color-warn)]'}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${ocrState === 'ready' ? 'bg-[var(--color-ok)]' : 'bg-[var(--color-warn)]'}`} />
          {ocrState === 'ready' ? (isHindi ? 'OCR + QR तैयार' : 'OCR + QR Ready') : ocrState === 'offline' ? 'Backend Offline' : ocrState === 'missing' ? 'Tesseract Missing' : 'Checking…'}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!qrActive ? (
          <button type="button" onClick={() => void startQr()} className="inline-flex h-8 items-center gap-1.5 rounded-[7px] bg-[var(--color-accent)] px-3.5 text-xs font-semibold text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-strong)]">
            <QrIcon size={13} />{isHindi ? 'कैमरा QR स्कैन' : 'Scan QR (Camera)'}
          </button>
        ) : (
          <>
            <button type="button" onClick={() => void captureFrameAndScan()} disabled={scanning} className="inline-flex h-8 items-center gap-1.5 rounded-[7px] bg-[var(--color-accent)] px-3.5 text-xs font-semibold text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-strong)] disabled:opacity-50">
              <QrIcon size={13} />{isHindi ? 'फ़ोटो लेकर स्कैन करें' : 'Capture & Scan'}
            </button>
            <button type="button" onClick={() => void stopQr()} className="inline-flex h-8 items-center gap-1 rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3 text-xs font-medium">
              <CloseIcon size={13} />{isHindi ? 'कैमरा बंद करें' : 'Stop Camera'}
            </button>
          </>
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

      {qrActive && (
        <div className="mx-auto mt-3 max-w-lg overflow-hidden rounded-[8px] border border-[var(--color-border)] bg-[#0b1116] p-2">
          <div id="kc-id-qr-reader" className="w-full" />
          <p className="mt-1.5 text-center text-[11px] text-slate-300">
            {isHindi
              ? 'QR को कैमरे के पास स्थिर रखें — या "फ़ोटो लेकर स्कैन करें" दबाएं।'
              : 'Hold the Aadhaar QR steady close to the lens — or click "Capture & Scan".'}
          </p>
        </div>
      )}

      {previewUrl && (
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
              : `Scanned (${scannedDoc.toUpperCase()}) — review the pre-filled fields below.`}
          </p>
          {filledLabels.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {filledLabels.map((lbl) => (
                <span key={lbl} className="rounded-full border border-[var(--color-ok-border)] bg-[var(--color-panel)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--color-ok)]">
                  ✓ {lbl}
                </span>
              ))}
            </div>
          )}
          {warnings.length > 0 && <ul className="mt-1 list-disc pl-5 text-[11px] text-[var(--color-text-secondary)]">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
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