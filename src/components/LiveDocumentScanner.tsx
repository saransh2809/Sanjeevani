import { useCallback, useEffect, useRef, useState } from 'react'
import { detectDocumentInImageData, type Quad } from '../cv/documentDetector'
import { warpDocumentToFile } from '../cv/perspectiveWarp'
import { DocumentStabilityTracker } from '../cv/stabilityTracker'
import { AlertIcon, CheckIcon, CloseIcon, RefreshIcon, ShieldIcon } from './Icons'

export type ScannerPhase =
  | 'initializing' | 'searching' | 'detected' | 'unstable'
  | 'ready' | 'capturing' | 'processing' | 'success' | 'error'

export interface CaptureOutcome {
  ok: boolean
  ocrConfidence?: number | null
  documentType?: string
}

interface LiveDocumentScannerProps {
  isHindi: boolean
  onCaptureFile: (file: File, meta: { warped: boolean; autoCaptured: boolean; documentConfidence: number | null }) => Promise<CaptureOutcome>
  onClose: () => void
}

const DETECT_INTERVAL_MS = 140
const DETECT_WIDTH = 360
const NO_FRAME_TIMEOUT_MS = 5000
const VIRTUAL_CAM_RE = /obs|virtual|snap\s*cam|manycam|droidcam\s*virtual|broadcast/i

function pickLaptopWebcam(devices: MediaDeviceInfo[]): MediaDeviceInfo | null {
  const cams = devices.filter((d) => d.kind === 'videoinput')
  if (!cams.length) return null
  const integrated = cams.find((d) => /integrated|built[\s\-]?in|webcam|hd\s*user|laptop|facetime/i.test(d.label) && !VIRTUAL_CAM_RE.test(d.label))
  if (integrated) return integrated
  return cams.find((d) => !VIRTUAL_CAM_RE.test(d.label)) ?? cams[0]
}

export function LiveDocumentScanner({ isHindi, onCaptureFile, onClose }: LiveDocumentScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const overlayRef = useRef<HTMLCanvasElement | null>(null)
  const detectCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const intervalRef = useRef<number | null>(null)
  const frameTimeoutRef = useRef<number | null>(null)
  const trackerRef = useRef(new DocumentStabilityTracker(5, 0.036, 0.38))
  const capturingRef = useRef(false)
  const pausedRef = useRef(false)
  const lastQuadRef = useRef<Quad | null>(null)
  const lastDocConfRef = useRef<number | null>(null)
  const lastDetectSizeRef = useRef<{ w: number; h: number }>({ w: DETECT_WIDTH, h: 270 })
  const originalCaptureRef = useRef<File | null>(null)

  const [phase, setPhase] = useState<ScannerPhase>('initializing')
  const [statusMessage, setStatusMessage] = useState(isHindi ? 'लैपटॉप वेबकैम शुरू हो रहा है…' : 'Starting laptop webcam…')
  const [cameraActive, setCameraActive] = useState(false)
  const [cameraLabel, setCameraLabel] = useState('')
  const [streamResolution, setStreamResolution] = useState('')
  const [autoCaptureEnabled, setAutoCaptureEnabled] = useState(true)
  const [progress, setProgress] = useState(0)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [deviceIdx, setDeviceIdx] = useState(0)
  const [flash, setFlash] = useState(false)
  const [errorDetail, setErrorDetail] = useState('')
  const [qualityHint, setQualityHint] = useState('')
  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState('')
  const [capturedMeta, setCapturedMeta] = useState<{
    width: number; height: number; warped: boolean; autoCaptured: boolean
    docConfidence: number | null; ocrConfidence: number | null; documentType: string
  } | null>(null)

  const revokePreview = useCallback(() => {
    setCapturedPreviewUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return '' })
  }, [])

  const clearTimers = useCallback(() => {
    if (intervalRef.current !== null) { window.clearInterval(intervalRef.current); intervalRef.current = null }
    if (frameTimeoutRef.current !== null) { window.clearTimeout(frameTimeoutRef.current); frameTimeoutRef.current = null }
  }, [])

  const stopStream = useCallback(() => {
    clearTimers()
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop()
      streamRef.current = null
    }
    if (videoRef.current) videoRef.current.srcObject = null
    if (overlayRef.current) {
      overlayRef.current.getContext('2d')?.clearRect(0, 0, overlayRef.current.width, overlayRef.current.height)
    }
    setCameraActive(false)
  }, [clearTimers])

  const drawOverlay = useCallback((quad: Quad | null, detectW: number, detectH: number, pct: number, ready: boolean, ok: boolean) => {
    const overlay = overlayRef.current
    const video = videoRef.current
    if (!overlay || !video) return
    const rect = overlay.getBoundingClientRect()
    const vw = Math.round(rect.width)
    const vh = Math.round(rect.height)
    if (!vw || !vh) return
    if (overlay.width !== vw || overlay.height !== vh) { overlay.width = vw; overlay.height = vh }
    const ctx = overlay.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, vw, vh)

    // Exact unmirrored object-contain rectangle of the actual webcam video frame
    const natW = video.videoWidth || detectW
    const natH = video.videoHeight || detectH
    const videoAspect = natW / Math.max(natH, 1)
    const boxAspect = vw / Math.max(vh, 1)
    const drawW = boxAspect > videoAspect ? vh * videoAspect : vw
    const drawH = boxAspect > videoAspect ? vh : vw / Math.max(videoAspect, 0.01)
    const offsetX = (vw - drawW) * 0.5
    const offsetY = (vh - drawH) * 0.5

    // Dashed guide box ONLY while searching (never treated as document detection)
    if (!quad) {
      const px = drawW * 0.14
      const py = drawH * 0.14
      ctx.save()
      ctx.setLineDash([8, 6])
      ctx.strokeStyle = 'rgba(243, 232, 223, 0.45)'
      ctx.lineWidth = 2
      ctx.strokeRect(offsetX + px, offsetY + py, drawW - px * 2, drawH - py * 2)
      ctx.restore()
      return
    }

    const sx = drawW / Math.max(detectW, 1)
    const sy = drawH / Math.max(detectH, 1)
    const pts = quad.map((p) => ({ x: offsetX + p.x * sx, y: offsetY + p.y * sy }))

    ctx.save()
    ctx.fillStyle = 'rgba(23, 19, 19, 0.36)'
    ctx.beginPath()
    ctx.rect(offsetX, offsetY, drawW, drawH)
    ctx.moveTo(pts[0].x, pts[0].y)
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y)
    ctx.closePath()
    ctx.fill('evenodd')
    ctx.restore()

    ctx.strokeStyle = ready ? '#38845b' : ok ? '#ffffff' : '#c18a39'
    ctx.lineWidth = ready ? 4 : 3
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(pts[0].x, pts[0].y)
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y)
    ctx.closePath()
    ctx.stroke()

    for (const p of pts) {
      ctx.fillStyle = ready ? '#38845b' : '#702626'
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.arc(p.x, p.y, 7, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }

    if (pct > 0 && pct < 1) {
      ctx.fillStyle = 'rgba(23, 19, 19, 0.6)'
      ctx.fillRect(offsetX + drawW * 0.2, offsetY + drawH - 18, drawW * 0.6, 6)
      ctx.fillStyle = '#c18a39'
      ctx.fillRect(offsetX + drawW * 0.2, offsetY + drawH - 18, drawW * 0.6 * pct, 6)
    }
  }, [])

  const measureAndShowPreview = useCallback(
    async (file: File, info: { warped: boolean; autoCaptured: boolean; docConfidence: number | null }) => {
      const url = URL.createObjectURL(file)
      const dims = await new Promise<{ w: number; h: number }>((resolve) => {
        const img = new Image()
        img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight })
        img.onerror = () => resolve({ w: 0, h: 0 })
        img.src = url
      })
      setCapturedPreviewUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return url })
      setCapturedMeta({
        width: dims.w, height: dims.h, warped: info.warped, autoCaptured: info.autoCaptured,
        docConfidence: info.docConfidence, ocrConfidence: null, documentType: '',
      })
    }, [],
  )

  const runOcrOnCapturedFile = useCallback(
    async (fileToSend: File, meta: { warped: boolean; autoCaptured: boolean; docConfidence: number | null }) => {
      setPhase('processing')
      setStatusMessage(isHindi ? 'दस्तावेज़ प्रोसेस हो रहा है…' : 'Processing captured document...')
      await measureAndShowPreview(fileToSend, meta)
      const outcome = await onCaptureFile(fileToSend, {
        warped: meta.warped, autoCaptured: meta.autoCaptured, documentConfidence: meta.docConfidence,
      })
      setCapturedMeta((prev) =>
        prev ? { ...prev, ocrConfidence: typeof outcome.ocrConfidence === 'number' ? outcome.ocrConfidence : null, documentType: outcome.documentType || '' } : prev,
      )
      if (outcome.ok) {
        setPhase('success')
        setStatusMessage(isHindi ? 'जानकारी सफलतापूर्वक निकाली गई। कृपया विवरण की जांच करें।' : 'Information extracted successfully. Please verify the details.')
      } else {
        setPhase('error')
        setErrorDetail(isHindi ? 'इस छवि से विवरण नहीं पढ़ा जा सका। "मूल फ़ोटो उपयोग करें" या "फिर से स्कैन करें" आज़माएं।' : 'Could not extract details clearly. Try "Use Original (Unwarped)" or "Scan Again".')
      }
    }, [isHindi, measureAndShowPreview, onCaptureFile],
  )

  const performCapture = useCallback(async (autoCaptured: boolean) => {
    if (capturingRef.current) return
    const video = videoRef.current
    if (!video || !video.videoWidth || !video.videoHeight) {
      setPhase('error'); setErrorDetail(isHindi ? 'वेबकैम फ्रेम तैयार नहीं है।' : 'Webcam frame is not ready yet.'); return
    }
    capturingRef.current = true; pausedRef.current = true; clearTimers()
    setPhase('capturing')
    setStatusMessage(isHindi ? 'दस्तावेज़ कैप्चर हो रहा है…' : 'Document aligned. Capturing automatically...')
    setFlash(true); window.setTimeout(() => setFlash(false), 160)
    try {
      const fullCanvas = document.createElement('canvas')
      fullCanvas.width = video.videoWidth; fullCanvas.height = video.videoHeight
      const fCtx = fullCanvas.getContext('2d')
      if (!fCtx) throw new Error('Unable to capture webcam frame.')
      fCtx.drawImage(video, 0, 0, fullCanvas.width, fullCanvas.height)
      const rawBlob = await new Promise<Blob | null>((res) => fullCanvas.toBlob(res, 'image/png'))
      if (rawBlob) originalCaptureRef.current = new File([rawBlob], 'webcam-original.png', { type: 'image/png' })

      let fileToSend: File; let warped = false
      const lastQuad = lastQuadRef.current; const docConfidence = lastDocConfRef.current
      if (lastQuad) {
        const dSize = lastDetectSizeRef.current
        const scaleX = fullCanvas.width / Math.max(dSize.w, 1)
        const scaleY = fullCanvas.height / Math.max(dSize.h, 1)
        const fullCorners = lastQuad.map((p) => ({
          x: Math.max(0, Math.min(fullCanvas.width - 1, p.x * scaleX)),
          y: Math.max(0, Math.min(fullCanvas.height - 1, p.y * scaleY)),
        })) as Quad
        const res = await warpDocumentToFile(fullCanvas, fullCorners, 1600)
        fileToSend = res.file; warped = res.warped
      } else if (originalCaptureRef.current) {
        fileToSend = originalCaptureRef.current
      } else {
        throw new Error('Failed to encode captured webcam frame.')
      }
      stopStream()
      await runOcrOnCapturedFile(fileToSend, { warped, autoCaptured, docConfidence })
    } catch (err) {
      stopStream(); setPhase('error')
      setErrorDetail(err instanceof Error ? err.message : 'Automatic capture failed. Click Retry.')
    } finally { capturingRef.current = false }
  }, [clearTimers, isHindi, runOcrOnCapturedFile, stopStream])

  const runDetectionTick = useCallback(() => {
    if (pausedRef.current || capturingRef.current) return
    const video = videoRef.current
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return
    let dCanvas = detectCanvasRef.current
    if (!dCanvas) { dCanvas = document.createElement('canvas'); detectCanvasRef.current = dCanvas }
    const dw = DETECT_WIDTH; const dh = Math.max(180, Math.round(dw * (video.videoHeight / video.videoWidth)))
    if (dCanvas.width !== dw || dCanvas.height !== dh) { dCanvas.width = dw; dCanvas.height = dh }
    lastDetectSizeRef.current = { w: dw, h: dh }
    const dCtx = dCanvas.getContext('2d', { willReadFrequently: true })
    if (!dCtx) return
    dCtx.drawImage(video, 0, 0, dw, dh)
    const det = detectDocumentInImageData(dCtx.getImageData(0, 0, dw, dh))
    lastDocConfRef.current = det.documentConfidence
    const stab = trackerRef.current.update(det)
    lastQuadRef.current = stab.smoothedCorners; setProgress(stab.progress)
    drawOverlay(stab.smoothedCorners, dw, dh, stab.progress, stab.shouldCapture && autoCaptureEnabled, stab.isStable)
    if (!det.detected) {
      setPhase('searching'); setStatusMessage(isHindi ? 'आधार दस्तावेज़ को लैपटॉप कैमरे के सामने सीधा रखें।' : 'Hold the Aadhaar card flat inside the camera view.')
      setQualityHint(det.quality.tooDark ? (isHindi ? 'रोशनी कम है।' : 'Lighting is low.') : det.quality.tooBright ? (isHindi ? 'चमक अधिक है।' : 'Too much glare.') : '')
      return
    }
    const docLabel = det.documentConfidence !== null ? `Doc: ${det.documentConfidence}%` : ''
    if (det.partialOutOfFrame || det.multipleCandidates || det.quality.tooDark || det.quality.tooBright || det.quality.blurry) {
      setPhase('detected'); setStatusMessage(det.reason)
      setQualityHint([docLabel, `Sharp: ${Math.round(det.quality.blurScore)}`, `Light: ${Math.round(det.quality.brightness)}`].filter(Boolean).join(' · '))
      return
    }
    setQualityHint(docLabel)
    if (stab.status === 'unstable') { setPhase('unstable'); setStatusMessage(isHindi ? 'दस्तावेज़ को स्थिर रखें।' : 'Keep the document steady.'); return }
    if (stab.status === 'ready' && autoCaptureEnabled) {
      setPhase('ready'); setStatusMessage(isHindi ? 'दस्तावेज़ सही है। अपने-आप कैप्चर हो रहा है…' : 'Document aligned. Capturing automatically...')
      void performCapture(true); return
    }
    setPhase('detected'); setStatusMessage(isHindi ? 'दस्तावेज़ मिल गया। स्थिर रखें।' : 'Document detected. Hold steady.')
  }, [autoCaptureEnabled, drawOverlay, isHindi, performCapture])

  const startCamera = useCallback(async (explicitDeviceId?: string) => {
    stopStream(); revokePreview(); originalCaptureRef.current = null; setCapturedMeta(null)
    trackerRef.current.reset(); lastQuadRef.current = null; lastDocConfRef.current = null
    pausedRef.current = false; capturingRef.current = false
    setProgress(0); setErrorDetail(''); setQualityHint(''); setStreamResolution('')
    setPhase('initializing'); setStatusMessage(isHindi ? 'वेबकैम अनुमति मांगी जा रही है…' : 'Requesting laptop webcam permission…')
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setPhase('error'); setErrorDetail(isHindi ? 'कैमरा एक्सेस के लिए HTTPS या localhost आवश्यक है।' : 'Laptop webcam access requires HTTPS or localhost.'); return
    }
    try {
      let targetId = explicitDeviceId
      if (!targetId) {
        const pre = await navigator.mediaDevices.enumerateDevices().catch(() => [])
        const picked = pickLaptopWebcam(pre)
        if (picked && picked.label) targetId = picked.deviceId
      }
      const videoConstraints: MediaTrackConstraints = targetId
        ? { deviceId: { exact: targetId }, width: { ideal: 1280 }, height: { ideal: 720 } }
        : { facingMode: { ideal: 'user' }, width: { ideal: 1280 }, height: { ideal: 720 } }
      const stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: false })
      streamRef.current = stream
      const track = stream.getVideoTracks()[0]
      if (track) {
        setCameraLabel(track.label || 'Built-in Webcam')
        track.addEventListener('ended', () => {
          clearTimers(); setCameraActive(false); setPhase('error')
          setErrorDetail(isHindi ? 'वेबकैम डिस्कनेक्ट हो गया।' : 'Laptop webcam was disconnected. Reconnect and click Retry.')
        })
      }
      const video = videoRef.current
      if (!video) return
      video.srcObject = stream; await video.play()
      try {
        const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput')
        setDevices(cams)
        if (track) { const idx = cams.findIndex((c) => c.label === track.label); if (idx >= 0) setDeviceIdx(idx) }
      } catch { /* ignore */ }
      frameTimeoutRef.current = window.setTimeout(() => {
        if (!videoRef.current?.videoWidth) {
          setPhase('error'); setErrorDetail(isHindi ? 'वेबकैम से वीडियो फ्रेम नहीं मिल रहे हैं।' : 'No video frames received from the webcam. Try Retry.')
        } else { setStreamResolution(`${videoRef.current.videoWidth}×${videoRef.current.videoHeight}`) }
      }, NO_FRAME_TIMEOUT_MS)
      video.addEventListener('loadedmetadata', () => {
        if (videoRef.current?.videoWidth) setStreamResolution(`${videoRef.current.videoWidth}×${videoRef.current.videoHeight}`)
      }, { once: true })
      setCameraActive(true); setPhase('searching')
      setStatusMessage(isHindi ? 'आधार दस्तावेज़ को लैपटॉप कैमरे के सामने सीधा रखें।' : 'Hold the Aadhaar card flat inside the camera view.')
      intervalRef.current = window.setInterval(runDetectionTick, DETECT_INTERVAL_MS)
    } catch (err) {
      const name = err instanceof DOMException ? err.name : ''
      setPhase('error')
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') setErrorDetail(isHindi ? 'कैमरा अनुमति अस्वीकार की गई।' : 'Camera permission was denied. Allow webcam access in browser settings and click Retry.')
      else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') setErrorDetail(isHindi ? 'कोई वेबकैम नहीं मिला।' : 'No built-in webcam found on this device.')
      else if (name === 'NotReadableError' || name === 'TrackStartError') setErrorDetail(isHindi ? 'वेबकैम किसी अन्य ऐप में उपयोग हो रहा है।' : 'Webcam is in use by another app. Close it and click Retry.')
      else setErrorDetail(err instanceof Error ? err.message : 'Unable to access laptop webcam.')
    }
  }, [clearTimers, isHindi, revokePreview, runDetectionTick, stopStream])

  useEffect(() => { void startCamera(); return () => { stopStream(); revokePreview() } }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!cameraActive || pausedRef.current) return
    if (intervalRef.current !== null) window.clearInterval(intervalRef.current)
    intervalRef.current = window.setInterval(runDetectionTick, DETECT_INTERVAL_MS)
    return () => { if (intervalRef.current !== null) { window.clearInterval(intervalRef.current); intervalRef.current = null } }
  }, [autoCaptureEnabled, cameraActive, runDetectionTick])

  const handleUseOriginal = async () => {
    if (!originalCaptureRef.current) return
    await runOcrOnCapturedFile(originalCaptureRef.current, { warped: false, autoCaptured: false, docConfidence: capturedMeta?.docConfidence ?? null })
  }

  const handleSwitchCamera = () => {
    if (devices.length <= 1) return
    const nextIdx = (deviceIdx + 1) % devices.length; setDeviceIdx(nextIdx); void startCamera(devices[nextIdx].deviceId)
  }

  const showingPreview = Boolean(capturedPreviewUrl) && (phase === 'processing' || phase === 'success' || phase === 'error')
  const badgeClass =
    phase === 'success' || phase === 'ready' ? 'border-[var(--color-ok-border)] bg-[var(--color-ok-bg)] text-[var(--color-ok)]'
    : phase === 'error' ? 'border-[var(--color-err-border)] bg-[var(--color-err-bg)] text-[var(--color-err)]'
    : phase === 'detected' || phase === 'unstable' || phase === 'capturing' || phase === 'processing' ? 'border-[var(--color-warn-border)] bg-[var(--color-warn-bg)] text-[var(--color-warn)]'
    : 'border-[var(--color-accent-border)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]'

  return (
    <div className="mt-3 overflow-hidden rounded-[12px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] shadow-[var(--shadow-soft)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <ShieldIcon size={14} className="text-[var(--color-accent)]" />
          <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--color-accent)]">
            {showingPreview ? (isHindi ? 'स्कैन किए गए दस्तावेज़ का पूर्वावलोकन' : 'Scanned Document Preview') : (isHindi ? 'लैपटॉप वेबकैम दस्तावेज़ स्कैनर' : 'Laptop Webcam Document Scanner')}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-[var(--color-text-secondary)]">
            <span className={`h-2 w-2 rounded-full ${cameraActive ? 'bg-[var(--color-ok)]' : 'bg-[var(--color-muted)]'}`} />
            {showingPreview ? 'Captured' : cameraActive ? `Active${streamResolution ? ` (${streamResolution})` : ''}` : 'Idle'}
          </span>
          {!showingPreview && (
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-panel)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--color-text-secondary)]">
              <input type="checkbox" checked={autoCaptureEnabled} onChange={(e) => setAutoCaptureEnabled(e.target.checked)} className="accent-[var(--color-accent)]" />
              {isHindi ? 'ऑटो-कैप्चर' : 'Auto-capture'}
            </label>
          )}
        </div>
      </div>

      <div className="relative mx-auto w-full bg-[#1a1414]">
        <video ref={videoRef} playsInline muted autoPlay className={`block max-h-[420px] w-full object-contain ${showingPreview ? 'hidden' : ''}`} />
        <canvas ref={overlayRef} className={`pointer-events-none absolute inset-0 h-full w-full ${showingPreview ? 'hidden' : ''}`} />
        {showingPreview && (
          <div className="flex flex-col items-center justify-center bg-[var(--color-surface)] p-4">
            <img src={capturedPreviewUrl} alt="Captured Aadhaar document preview" className="max-h-[380px] w-full rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] object-contain shadow-[var(--shadow-soft)]" />
          </div>
        )}
        {flash && <div className="pointer-events-none absolute inset-0 bg-white/80" />}
      </div>

      {showingPreview && capturedMeta && (
        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--color-border)] bg-[var(--color-surface)]/60 px-4 py-2 text-[11px]">
          <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-panel)] px-2.5 py-0.5 font-medium text-[var(--color-text-secondary)]">
            {capturedMeta.warped ? 'Perspective-corrected' : 'Original webcam frame'}{capturedMeta.width > 0 ? ` · ${capturedMeta.width}×${capturedMeta.height}px` : ''}
          </span>
          {capturedMeta.docConfidence !== null && (
            <span className="rounded-full border border-[var(--color-accent-border)] bg-[var(--color-accent-soft)] px-2.5 py-0.5 font-medium text-[var(--color-accent)]">
              Document Detection: {capturedMeta.docConfidence}%
            </span>
          )}
          {capturedMeta.ocrConfidence !== null && (
            <span className="rounded-full border border-[var(--color-ok-border)] bg-[var(--color-ok-bg)] px-2.5 py-0.5 font-medium text-[var(--color-ok)]">
              OCR Confidence: {capturedMeta.ocrConfidence}%
            </span>
          )}
        </div>
      )}

      <div className="space-y-3 p-4">
        <div className={`flex flex-wrap items-center justify-between gap-2 rounded-[8px] border px-3 py-2 text-xs font-medium ${badgeClass}`}>
          <span className="flex items-center gap-2">
            {phase === 'success' ? <CheckIcon size={14} /> : phase === 'error' ? <AlertIcon size={14} /> : null}
            <span>{phase === 'error' ? errorDetail || statusMessage : statusMessage}</span>
          </span>
          {!showingPreview && qualityHint && phase !== 'error' && <span className="font-mono-num text-[10.5px] opacity-85">{qualityHint}</span>}
        </div>
        {!showingPreview && (
          <p className="text-[11px] text-[var(--color-muted)]">
            {cameraLabel ? `${cameraLabel} · ` : ''}
            {isHindi ? 'प्रीव्यू सीधा (बिना मिरर) दिखाया जाता है।' : 'Preview is unmirrored so Aadhaar text and OCR coordinates match 1:1. Dashed box is a guide only.'}
          </p>
        )}
        {progress > 0 && !showingPreview && phase !== 'error' && (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-surface)]">
            <div className="h-full rounded-full bg-[var(--color-accent)] transition-all duration-150" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {showingPreview || phase === 'error' ? (
              <button type="button" onClick={() => void startCamera()} className="inline-flex h-8 items-center gap-1.5 rounded-[7px] bg-[var(--color-accent)] px-3.5 text-xs font-semibold text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-strong)]">
                <RefreshIcon size={13} />{phase === 'success' ? (isHindi ? 'फिर से स्कैन करें' : 'Scan Again') : (isHindi ? 'पुनः प्रयास करें' : 'Retry')}
              </button>
            ) : (
              <button type="button" onClick={() => void performCapture(false)} disabled={!cameraActive || phase === 'capturing' || phase === 'processing'} className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3 text-xs font-medium text-[var(--color-text)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] disabled:opacity-50">
                {isHindi ? 'मैनुअल कैप्चर' : 'Manual Capture'}
              </button>
            )}
            {showingPreview && capturedMeta?.warped && originalCaptureRef.current && (
              <button type="button" onClick={() => void handleUseOriginal()} disabled={phase === 'processing'} className="inline-flex h-8 items-center rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3 text-xs font-medium text-[var(--color-text)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] disabled:opacity-50">
                {isHindi ? 'मूल (बिना क्रॉप) फ़ोटो उपयोग करें' : 'Use Original (Unwarped)'}
              </button>
            )}
            {!showingPreview && devices.length > 1 && (
              <button type="button" onClick={handleSwitchCamera} className="inline-flex h-8 items-center rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]">
                {isHindi ? 'कैमरा बदलें' : 'Switch Camera'}
              </button>
            )}
          </div>
          <button type="button" onClick={() => { stopStream(); revokePreview(); onClose() }} className="inline-flex h-8 items-center gap-1 rounded-[7px] border border-[var(--color-border)] bg-[var(--color-panel)] px-3 text-xs font-medium text-[var(--color-muted)] hover:text-[var(--color-text)]">
            <CloseIcon size={13} />{isHindi ? 'बंद करें' : 'Cancel'}
          </button>
        </div>
      </div>
    </div>
  )
}
