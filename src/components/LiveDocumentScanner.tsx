import { useCallback, useEffect, useRef, useState } from 'react'
import { detectDocumentInImageData, type Quad } from '../cv/documentDetector'
import { warpDocumentToFile } from '../cv/perspectiveWarp'
import { DocumentStabilityTracker } from '../cv/stabilityTracker'
import { AlertIcon, CheckIcon, CloseIcon, RefreshIcon, ShieldIcon } from './Icons'

export type ScannerPhase =
  | 'initializing'
  | 'searching'
  | 'detected'
  | 'unstable'
  | 'ready'
  | 'capturing'
  | 'processing'
  | 'success'
  | 'error'

interface LiveDocumentScannerProps {
  isHindi: boolean
  onCaptureFile: (file: File, meta: { warped: boolean; autoCaptured: boolean }) => Promise<boolean>
  onClose: () => void
}

const DETECT_INTERVAL_MS = 140
const DETECT_WIDTH = 360
const NO_FRAME_TIMEOUT_MS = 4500

export function LiveDocumentScanner({ isHindi, onCaptureFile, onClose }: LiveDocumentScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const overlayRef = useRef<HTMLCanvasElement | null>(null)
  const detectCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const intervalRef = useRef<number | null>(null)
  const frameTimeoutRef = useRef<number | null>(null)
  const trackerRef = useRef(new DocumentStabilityTracker(6, 0.032, 0.35))
  const capturingRef = useRef(false)
  const pausedRef = useRef(false)
  const lastQuadRef = useRef<Quad | null>(null)
  const lastDetectSizeRef = useRef<{ w: number; h: number }>({ w: DETECT_WIDTH, h: 270 })

  const [phase, setPhase] = useState<ScannerPhase>('initializing')
  const [statusMessage, setStatusMessage] = useState(
    isHindi ? 'कैमरा शुरू हो रहा है…' : 'Starting camera…',
  )
  const [cameraActive, setCameraActive] = useState(false)
  const [autoCaptureEnabled, setAutoCaptureEnabled] = useState(true)
  const [progress, setProgress] = useState(0)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [deviceIdx, setDeviceIdx] = useState(0)
  const [facing, setFacing] = useState<'environment' | 'user'>('environment')
  const [flash, setFlash] = useState(false)
  const [errorDetail, setErrorDetail] = useState('')
  const [qualityHint, setQualityHint] = useState('')

  const clearTimers = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current)
      intervalRef.current = null
    }
    if (frameTimeoutRef.current !== null) {
      window.clearTimeout(frameTimeoutRef.current)
      frameTimeoutRef.current = null
    }
  }, [])

  const stopStream = useCallback(() => {
    clearTimers()
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop()
      }
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    if (overlayRef.current) {
      const ctx = overlayRef.current.getContext('2d')
      ctx?.clearRect(0, 0, overlayRef.current.width, overlayRef.current.height)
    }
    setCameraActive(false)
  }, [clearTimers])

  const drawOverlay = useCallback(
    (quad: Quad | null, detectW: number, detectH: number, pct: number, ready: boolean, ok: boolean) => {
      const overlay = overlayRef.current
      const video = videoRef.current
      if (!overlay || !video) return
      const rect = overlay.getBoundingClientRect()
      const vw = Math.round(rect.width)
      const vh = Math.round(rect.height)
      if (!vw || !vh) return
      if (overlay.width !== vw || overlay.height !== vh) {
        overlay.width = vw
        overlay.height = vh
      }
      const ctx = overlay.getContext('2d')
      if (!ctx) return
      ctx.clearRect(0, 0, vw, vh)

      // Compute exact rendered object-contain rectangle of the video frame
      const natW = video.videoWidth || detectW
      const natH = video.videoHeight || detectH
      const videoAspect = natW / Math.max(natH, 1)
      const boxAspect = vw / Math.max(vh, 1)
      const drawW = boxAspect > videoAspect ? vh * videoAspect : vw
      const drawH = boxAspect > videoAspect ? vh : vw / Math.max(videoAspect, 0.01)
      const offsetX = (vw - drawW) * 0.5
      const offsetY = (vh - drawH) * 0.5

      // Subtle guiding frame corners while searching
      if (!quad) {
        const padX = vw * 0.1
        const padY = vh * 0.1
        const len = Math.min(vw, vh) * 0.08
        ctx.strokeStyle = 'rgba(243, 232, 223, 0.72)'
        ctx.lineWidth = 3
        ctx.lineCap = 'round'
        const corners = [
          [padX, padY, 1, 1],
          [vw - padX, padY, -1, 1],
          [vw - padX, vh - padY, -1, -1],
          [padX, vh - padY, 1, -1],
        ]
        for (const [cx, cy, dx, dy] of corners) {
          ctx.beginPath()
          ctx.moveTo(cx + dx * len, cy)
          ctx.lineTo(cx, cy)
          ctx.lineTo(cx, cy + dy * len)
          ctx.stroke()
        }
        return
      }

      const sx = drawW / Math.max(detectW, 1)
      const sy = drawH / Math.max(detectH, 1)
      const pts = quad.map((p) => ({ x: offsetX + p.x * sx, y: offsetY + p.y * sy }))

      // Dim outside area lightly and highlight document interior
      ctx.save()
      ctx.fillStyle = 'rgba(23, 19, 19, 0.35)'
      ctx.beginPath()
      ctx.rect(0, 0, vw, vh)
      ctx.moveTo(pts[0].x, pts[0].y)
      for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y)
      ctx.closePath()
      ctx.fill('evenodd')
      ctx.restore()

      const strokeColor = ready ? '#38845b' : ok ? '#f3e8df' : '#c18a39'
      ctx.strokeStyle = strokeColor
      ctx.lineWidth = ready ? 4 : 3
      ctx.lineJoin = 'round'
      ctx.beginPath()
      ctx.moveTo(pts[0].x, pts[0].y)
      for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y)
      ctx.closePath()
      ctx.stroke()

      // Four visible corner handles
      for (const p of pts) {
        ctx.fillStyle = ready ? '#38845b' : '#702626'
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 2.5
        ctx.beginPath()
        ctx.arc(p.x, p.y, 7, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      }

      // Subtle progress bar along bottom of detected document while holding steady
      if (pct > 0 && pct < 1) {
        const bx = vw * 0.2
        const bw = vw * 0.6
        const by = vh - 16
        ctx.fillStyle = 'rgba(23, 19, 19, 0.55)'
        ctx.fillRect(bx, by, bw, 5)
        ctx.fillStyle = '#c18a39'
        ctx.fillRect(bx, by, bw * pct, 5)
      }
    },
    [],
  )

  const performCapture = useCallback(
    async (autoCaptured: boolean) => {
      if (capturingRef.current) return
      const video = videoRef.current
      if (!video || !video.videoWidth || !video.videoHeight) {
        setPhase('error')
        setErrorDetail(
          isHindi
            ? 'कैमरा फ्रेम तैयार नहीं है। कृपया दोबारा प्रयास करें।'
            : 'Camera frame is not ready yet. Please try again.',
        )
        return
      }
      capturingRef.current = true
      pausedRef.current = true
      setPhase('capturing')
      setStatusMessage(
        isHindi ? 'दस्तावेज़ कैप्चर हो रहा है…' : 'Document aligned. Capturing automatically...',
      )
      setFlash(true)
      window.setTimeout(() => setFlash(false), 180)

      try {
        const fullCanvas = document.createElement('canvas')
        fullCanvas.width = video.videoWidth
        fullCanvas.height = video.videoHeight
        const fCtx = fullCanvas.getContext('2d')
        if (!fCtx) throw new Error('Unable to capture video frame.')
        fCtx.drawImage(video, 0, 0, fullCanvas.width, fullCanvas.height)

        let fileToSend: File
        let warped = false
        const lastQuad = lastQuadRef.current
        if (lastQuad) {
          const dSize = lastDetectSizeRef.current
          const scaleX = fullCanvas.width / Math.max(dSize.w, 1)
          const scaleY = fullCanvas.height / Math.max(dSize.h, 1)
          const fullCorners = lastQuad.map((p) => ({
            x: Math.max(0, Math.min(fullCanvas.width - 1, p.x * scaleX)),
            y: Math.max(0, Math.min(fullCanvas.height - 1, p.y * scaleY)),
          })) as Quad
          const res = await warpDocumentToFile(fullCanvas, fullCorners, 1600)
          fileToSend = res.file
          warped = res.warped
        } else {
          const blob = await new Promise<Blob | null>((res) => fullCanvas.toBlob(res, 'image/png'))
          if (!blob) throw new Error('Failed to encode captured frame.')
          fileToSend = new File([blob], 'manual-camera-capture.png', { type: 'image/png' })
        }

        setPhase('processing')
        setStatusMessage(isHindi ? 'दस्तावेज़ प्रोसेस हो रहा है…' : 'Processing document...')
        clearTimers()

        const ok = await onCaptureFile(fileToSend, { warped, autoCaptured })
        if (ok) {
          setPhase('success')
          setStatusMessage(
            isHindi
              ? 'जानकारी सफलतापूर्वक निकाली गई। कृपया विवरण की जांच करें।'
              : 'Information extracted successfully. Please verify the details.',
          )
          stopStream()
        } else {
          setPhase('error')
          setErrorDetail(
            isHindi
              ? 'दस्तावेज़ पढ़ने में समस्या हुई। रोशनी सुधारकर फिर कोशिश करें।'
              : 'Unable to extract details clearly. Improve lighting and retry.',
          )
        }
      } catch (err) {
        setPhase('error')
        setErrorDetail(
          err instanceof Error
            ? err.message
            : 'Automatic capture failed. Please try again or upload a photo.',
        )
      } finally {
        capturingRef.current = false
      }
    },
    [clearTimers, isHindi, onCaptureFile, stopStream],
  )

  const runDetectionTick = useCallback(() => {
    if (pausedRef.current || capturingRef.current) return
    const video = videoRef.current
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return

    let dCanvas = detectCanvasRef.current
    if (!dCanvas) {
      dCanvas = document.createElement('canvas')
      detectCanvasRef.current = dCanvas
    }
    const aspect = video.videoHeight / video.videoWidth
    const dw = DETECT_WIDTH
    const dh = Math.max(180, Math.round(dw * aspect))
    if (dCanvas.width !== dw || dCanvas.height !== dh) {
      dCanvas.width = dw
      dCanvas.height = dh
    }
    lastDetectSizeRef.current = { w: dw, h: dh }

    const dCtx = dCanvas.getContext('2d', { willReadFrequently: true })
    if (!dCtx) return
    dCtx.drawImage(video, 0, 0, dw, dh)
    const imgData = dCtx.getImageData(0, 0, dw, dh)

    const det = detectDocumentInImageData(imgData)
    const stab = trackerRef.current.update(det)
    lastQuadRef.current = stab.smoothedCorners
    setProgress(stab.progress)

    drawOverlay(
      stab.smoothedCorners,
      dw,
      dh,
      stab.progress,
      stab.shouldCapture && autoCaptureEnabled,
      stab.isStable,
    )

    if (!det.detected) {
      setPhase('searching')
      setStatusMessage(
        isHindi
          ? 'दस्तावेज़ को स्कैनिंग क्षेत्र के अंदर रखें।'
          : 'Position the document inside the scanning area.',
      )
      setQualityHint(
        det.quality.tooDark
          ? isHindi ? 'रोशनी कम है।' : 'Lighting is low.'
          : det.quality.tooBright
            ? isHindi ? 'चमक अधिक है।' : 'Too much glare.'
            : '',
      )
      return
    }

    if (det.partialOutOfFrame || det.multipleCandidates || det.quality.tooDark || det.quality.tooBright || det.quality.blurry) {
      setPhase('detected')
      setStatusMessage(det.reason)
      setQualityHint(`Blur score: ${Math.round(det.quality.blurScore)} · Light: ${Math.round(det.quality.brightness)}`)
      return
    }

    setQualityHint('')
    if (stab.status === 'unstable') {
      setPhase('unstable')
      setStatusMessage(isHindi ? 'दस्तावेज़ को स्थिर रखें।' : 'Keep the document steady.')
      return
    }

    if (stab.status === 'ready' && autoCaptureEnabled) {
      setPhase('ready')
      setStatusMessage(
        isHindi
          ? 'दस्तावेज़ सही है। अपने-आप कैप्चर हो रहा है…'
          : 'Document aligned. Capturing automatically...',
      )
      void performCapture(true)
      return
    }

    setPhase('detected')
    setStatusMessage(isHindi ? 'दस्तावेज़ मिल गया। स्थिर रखें।' : 'Document detected. Hold steady.')
  }, [autoCaptureEnabled, drawOverlay, isHindi, performCapture])

  const startCamera = useCallback(
    async (explicitDeviceId?: string, nextFacing?: 'environment' | 'user') => {
      stopStream()
      trackerRef.current.reset()
      lastQuadRef.current = null
      pausedRef.current = false
      capturingRef.current = false
      setProgress(0)
      setErrorDetail('')
      setQualityHint('')
      setPhase('initializing')
      setStatusMessage(isHindi ? 'कैमरा अनुमति मांगी जा रही है…' : 'Requesting camera permission…')

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setPhase('error')
        setErrorDetail(
          isHindi
            ? 'यह ब्राउज़र या असुरक्षित (HTTP) कनेक्शन कैमरा समर्थन नहीं करता। HTTPS या localhost उपयोग करें या फोटो अपलोड करें।'
            : 'Camera access requires HTTPS or localhost in a supported browser. Use "Upload Aadhaar / QR Image" instead.',
        )
        return
      }

      try {
        const videoConstraints: MediaTrackConstraints = explicitDeviceId
          ? { deviceId: { exact: explicitDeviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }
          : { facingMode: { ideal: nextFacing ?? facing }, width: { ideal: 1920 }, height: { ideal: 1080 } }

        const stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: false })
        streamRef.current = stream

        const videoTrack = stream.getVideoTracks()[0]
        if (videoTrack) {
          videoTrack.addEventListener('ended', () => {
            clearTimers()
            setCameraActive(false)
            setPhase('error')
            setErrorDetail(
              isHindi
                ? 'कैमरा डिस्कनेक्ट हो गया। कृपया पुनः प्रयास करें।'
                : 'Camera was disconnected. Reconnect and click Retry.',
            )
          })
        }

        const video = videoRef.current
        if (!video) return
        video.srcObject = stream
        await video.play()

        // Enumerate cameras for Switch Camera button
        try {
          const all = await navigator.mediaDevices.enumerateDevices()
          setDevices(all.filter((d) => d.kind === 'videoinput'))
        } catch {
          // ignore
        }

        // Verify actual video frames are arriving
        frameTimeoutRef.current = window.setTimeout(() => {
          if (!videoRef.current || !videoRef.current.videoWidth) {
            setPhase('error')
            setErrorDetail(
              isHindi
                ? 'कैमरे से वीडियो फ्रेम नहीं मिल रहे हैं। कृपया दूसरा कैमरा चुनें या फोटो अपलोड करें।'
                : 'No video frames received from the camera. Try switching cameras or uploading a photo.',
            )
          }
        }, NO_FRAME_TIMEOUT_MS)

        setCameraActive(true)
        setPhase('searching')
        setStatusMessage(
          isHindi
            ? 'दस्तावेज़ को स्कैनिंग क्षेत्र के अंदर रखें।'
            : 'Position the document inside the scanning area.',
        )

        intervalRef.current = window.setInterval(runDetectionTick, DETECT_INTERVAL_MS)
      } catch (err) {
        const name = err instanceof DOMException ? err.name : ''
        setPhase('error')
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setErrorDetail(
            isHindi
              ? 'कैमरा अनुमति अस्वीकार की गई। ब्राउज़र सेटिंग्स में अनुमति दें और पुनः प्रयास करें।'
              : 'Camera permission was denied. Allow camera access in browser settings and click Retry.',
          )
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setErrorDetail(
            isHindi
              ? 'कोई कैमरा नहीं मिला। कृपया "आधार / QR फोटो अपलोड करें" विकल्प का उपयोग करें।'
              : 'No camera device found. Use "Upload Aadhaar / QR Image" instead.',
          )
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
          setErrorDetail(
            isHindi
              ? 'कैमरा किसी अन्य ऐप द्वारा उपयोग में है। उसे बंद करके पुनः प्रयास करें।'
              : 'Camera is currently in use by another application. Close it and click Retry.',
          )
        } else {
          setErrorDetail(
            err instanceof Error
              ? err.message
              : 'Unable to detect document. Improve lighting and position the document inside the frame.',
          )
        }
      }
    },
    [clearTimers, facing, isHindi, runDetectionTick, stopStream],
  )

  useEffect(() => {
    void startCamera()
    return () => stopStream()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Keep detection loop bound to latest autoCaptureEnabled setting
  useEffect(() => {
    if (!cameraActive || pausedRef.current) return
    if (intervalRef.current !== null) window.clearInterval(intervalRef.current)
    intervalRef.current = window.setInterval(runDetectionTick, DETECT_INTERVAL_MS)
    return () => {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current)
        intervalRef.current = null
      }
    }
  }, [autoCaptureEnabled, cameraActive, runDetectionTick])

  const handleSwitchCamera = () => {
    if (devices.length > 1) {
      const nextIdx = (deviceIdx + 1) % devices.length
      setDeviceIdx(nextIdx)
      void startCamera(devices[nextIdx].deviceId)
    } else {
      const nf = facing === 'environment' ? 'user' : 'environment'
      setFacing(nf)
      void startCamera(undefined, nf)
    }
  }

  const badgeClass =
    phase === 'success' || phase === 'ready'
      ? 'border-[var(--color-ok-border)] bg-[var(--color-ok-bg)] text-[var(--color-ok)]'
      : phase === 'error'
        ? 'border-[var(--color-err-border)] bg-[var(--color-err-bg)] text-[var(--color-err)]'
        : phase === 'detected' || phase === 'unstable' || phase === 'capturing' || phase === 'processing'
          ? 'border-[var(--color-warn-border)] bg-[var(--color-warn-bg)] text-[var(--color-warn)]'
          : 'border-[var(--color-accent-border)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]'

  return (
    <div className="mt-3 overflow-hidden rounded-[12px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] shadow-[var(--shadow-soft)]">
      {/* Scanner Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <ShieldIcon size={14} className="text-[var(--color-accent)]" />
          <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--color-accent)]">
            {isHindi ? 'ऑटो डॉक्यूमेंट स्कैनर' : 'Document Scanner'}
          </span>
        </div>
        <div className="flex items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-[var(--color-text-secondary)]">
            <span className={`h-2 w-2 rounded-full ${cameraActive ? 'bg-[var(--color-ok)]' : 'bg-[var(--color-muted)]'}`} />
            {cameraActive ? 'Camera Active' : 'Camera Idle'}
          </span>
          <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-panel)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--color-text-secondary)]">
            <input
              type="checkbox"
              checked={autoCaptureEnabled}
              onChange={(e) => setAutoCaptureEnabled(e.target.checked)}
              className="accent-[var(--color-accent)]"
            />
            {isHindi ? 'ऑटो-कैप्चर' : 'Auto-capture'}
          </label>
        </div>
      </div>

      {/* Live Video + Aligned Detection Overlay */}
      <div className="relative mx-auto w-full bg-[#1a1414]">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`block max-h-[420px] w-full object-contain ${phase === 'success' ? 'hidden' : ''}`}
        />
        <canvas
          ref={overlayRef}
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
        {flash && (
          <div className="pointer-events-none absolute inset-0 bg-white/75 transition-opacity" />
        )}
      </div>

      {/* Status Banner + Progress */}
      <div className="space-y-3 p-4">
        <div className={`flex flex-wrap items-center justify-between gap-2 rounded-[8px] border px-3 py-2 text-xs font-medium ${badgeClass}`}>
          <span className="flex items-center gap-2">
            {phase === 'success' ? (
              <CheckIcon size={14} />
            ) : phase === 'error' ? (
              <AlertIcon size={14} />
            ) : null}
            <span>{phase === 'error' ? errorDetail || statusMessage : statusMessage}</span>
          </span>
          {qualityHint && phase !== 'error' && (
            <span className="font-mono-num text-[10.5px] opacity-80">{qualityHint}</span>
          )}
        </div>

        {progress > 0 && phase !== 'success' && phase !== 'error' && (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-surface)]">
            <div
              className="h-full rounded-full bg-[var(--color-accent)] transition-all duration-150"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        )}

        {/* Action Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {phase === 'error' || phase === 'success' ? (
              <button
                type="button"
                onClick={() => void startCamera()}
                className="inline-flex h-8 items-center gap-1.5 rounded-[7px] bg-[var(--color-accent)] px-3.5 text-xs font-semibold text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-strong)]"
              >
                <RefreshIcon size={13} />
                {phase === 'success' ? (isHindi ? 'फिर से स्कैन करें' : 'Scan Again') : (isHindi ? 'पुनः प्रयास करें' : 'Retry')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void performCapture(false)}
                disabled={!cameraActive || phase === 'capturing' || phase === 'processing'}
                className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3 text-xs font-medium text-[var(--color-text)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] disabled:opacity-50"
              >
                {isHindi ? 'मैनुअल कैप्चर' : 'Manual Capture'}
              </button>
            )}

            <button
              type="button"
              onClick={handleSwitchCamera}
              className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]"
            >
              {isHindi ? 'कैमरा बदलें' : 'Switch Camera'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => { stopStream(); onClose() }}
            className="inline-flex h-8 items-center gap-1 rounded-[7px] border border-[var(--color-border)] bg-[var(--color-panel)] px-3 text-xs font-medium text-[var(--color-muted)] hover:text-[var(--color-text)]"
          >
            <CloseIcon size={13} />
            {isHindi ? 'बंद करें' : 'Cancel'}
          </button>
        </div>
      </div>
    </div>
  )
}
