/**
 * Pure-TypeScript homography solver + bilinear perspective correction & light OCR enhancement.
 * Zero external dependencies — preserves full capture resolution for the existing OCR pipeline.
 */

import type { Point2D, Quad } from './documentDetector'

/** Solve 8x8 linear system Ax = b via Gaussian elimination with partial pivoting. */
function solveLinear8(A: number[][], b: number[]): number[] | null {
  const n = 8
  const M = A.map((row, i) => [...row, b[i]])
  for (let col = 0; col < n; col++) {
    let pivot = col
    let maxVal = Math.abs(M[col][col])
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(M[r][col])
      if (v > maxVal) {
        maxVal = v
        pivot = r
      }
    }
    if (maxVal < 1e-10) return null
    if (pivot !== col) {
      const tmp = M[col]
      M[col] = M[pivot]
      M[pivot] = tmp
    }
    const div = M[col][col]
    for (let j = col; j <= n; j++) M[col][j] /= div
    for (let r = 0; r < n; r++) {
      if (r === col) continue
      const f = M[r][col]
      for (let j = col; j <= n; j++) M[r][j] -= f * M[col][j]
    }
  }
  return M.map((row) => row[n])
}

/** Compute homography mapping dst points -> src points (for inverse warp sampling). */
function computeHomography(dst: Point2D[], src: Point2D[]): number[] | null {
  const A: number[][] = []
  const b: number[] = []
  for (let i = 0; i < 4; i++) {
    const { x: u, y: v } = dst[i]
    const { x, y } = src[i]
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x])
    b.push(x)
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y])
    b.push(y)
  }
  const h = solveLinear8(A, b)
  if (!h) return null
  return [...h, 1]
}

function edgeLen(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/** Light non-destructive contrast stretch so printed text stays crisp without erasing strokes. */
function enhanceContrastLight(imgData: ImageData): void {
  const d = imgData.data
  const hist = new Uint32Array(256)
  const total = d.length / 4
  for (let i = 0; i < d.length; i += 4) {
    const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) | 0
    hist[lum]++
  }
  let acc = 0
  let lo = 0
  for (let i = 0; i < 256; i++) {
    acc += hist[i]
    if (acc >= total * 0.01) { lo = i; break }
  }
  acc = 0
  let hi = 255
  for (let i = 255; i >= 0; i--) {
    acc += hist[i]
    if (acc >= total * 0.01) { hi = i; break }
  }
  const span = hi - lo
  if (span < 40 || span > 235) return // already balanced or too flat
  const scale = 255 / span
  for (let i = 0; i < d.length; i += 4) {
    d[i] = Math.max(0, Math.min(255, Math.round((d[i] - lo) * scale)))
    d[i + 1] = Math.max(0, Math.min(255, Math.round((d[i + 1] - lo) * scale)))
    d[i + 2] = Math.max(0, Math.min(255, Math.round((d[i + 2] - lo) * scale)))
  }
}

export async function warpDocumentToFile(
  sourceCanvas: HTMLCanvasElement,
  corners: Quad,
  maxWidth = 1600,
): Promise<{ file: File; warped: boolean }> {
  const fallbackToOriginal = async (): Promise<{ file: File; warped: boolean }> => {
    const blob = await new Promise<Blob | null>((res) => sourceCanvas.toBlob(res, 'image/png'))
    if (!blob) throw new Error('Unable to encode captured frame.')
    return { file: new File([blob], 'camera-capture.png', { type: 'image/png' }), warped: false }
  }

  try {
    const sw = sourceCanvas.width
    const sh = sourceCanvas.height
    const rawW = Math.max(edgeLen(corners[0], corners[1]), edgeLen(corners[3], corners[2]))
    const rawH = Math.max(edgeLen(corners[0], corners[3]), edgeLen(corners[1], corners[2]))
    if (rawW < 120 || rawH < 80) return fallbackToOriginal()

    const scale = rawW > maxWidth ? maxWidth / rawW : 1
    const dw = Math.max(200, Math.round(rawW * scale))
    const dh = Math.max(120, Math.round(rawH * scale))

    const dstCorners: Quad = [
      { x: 0, y: 0 },
      { x: dw - 1, y: 0 },
      { x: dw - 1, y: dh - 1 },
      { x: 0, y: dh - 1 },
    ]
    const H = computeHomography(dstCorners, corners)
    if (!H) return fallbackToOriginal()

    const sCtx = sourceCanvas.getContext('2d')
    if (!sCtx) return fallbackToOriginal()
    const srcImg = sCtx.getImageData(0, 0, sw, sh)
    const sd = srcImg.data

    const outCanvas = document.createElement('canvas')
    outCanvas.width = dw
    outCanvas.height = dh
    const oCtx = outCanvas.getContext('2d')
    if (!oCtx) return fallbackToOriginal()
    const outImg = oCtx.createImageData(dw, dh)
    const od = outImg.data

    // Bilinear inverse homography warp
    for (let v = 0; v < dh; v++) {
      for (let u = 0; u < dw; u++) {
        const denom = H[6] * u + H[7] * v + H[8]
        if (Math.abs(denom) < 1e-6) continue
        const sx = (H[0] * u + H[1] * v + H[2]) / denom
        const sy = (H[3] * u + H[4] * v + H[5]) / denom
        if (sx < 0 || sy < 0 || sx >= sw - 1 || sy >= sh - 1) continue

        const x0 = sx | 0
        const y0 = sy | 0
        const fx = sx - x0
        const fy = sy - y0
        const w00 = (1 - fx) * (1 - fy)
        const w10 = fx * (1 - fy)
        const w01 = (1 - fx) * fy
        const w11 = fx * fy

        const i00 = (y0 * sw + x0) * 4
        const i10 = i00 + 4
        const i01 = i00 + sw * 4
        const i11 = i01 + 4
        const di = (v * dw + u) * 4

        od[di] = sd[i00] * w00 + sd[i10] * w10 + sd[i01] * w01 + sd[i11] * w11
        od[di + 1] = sd[i00 + 1] * w00 + sd[i10 + 1] * w10 + sd[i01 + 1] * w01 + sd[i11 + 1] * w11
        od[di + 2] = sd[i00 + 2] * w00 + sd[i10 + 2] * w10 + sd[i01 + 2] * w01 + sd[i11 + 2] * w11
        od[di + 3] = 255
      }
    }

    enhanceContrastLight(outImg)
    oCtx.putImageData(outImg, 0, 0)

    const blob = await new Promise<Blob | null>((res) => outCanvas.toBlob(res, 'image/png'))
    if (!blob) return fallbackToOriginal()
    return { file: new File([blob], 'scanned-document.png', { type: 'image/png' }), warped: true }
  } catch {
    return fallbackToOriginal()
  }
}
