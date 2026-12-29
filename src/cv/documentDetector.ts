/**
 * Pure-TypeScript real-time document boundary detector (100% offline, zero external deps).
 *
 * Pipeline on downscaled detection frames (e.g. 320x240):
 *   1. Grayscale (BT.601 luminance)
 *   2. 3x3 Gaussian smoothing
 *   3. Sobel gradient magnitude + adaptive percentile edge thresholding
 *   4. 3x3 binary dilation to bridge small edge gaps
 *   5. Connected-component analysis on edge-bounded bright regions / outer edge components
 *   6. Convex hull (Andrew's monotone chain) + Ramer-Douglas-Peucker simplification -> 4 corners
 *   7. Strict document quadrilateral validation (convexity, area ratio, angles, aspect ratio, edge margins)
 *   8. ROI brightness & Laplacian-variance blur quality metrics
 */

export interface Point2D {
  x: number
  y: number
}

export type Quad = [Point2D, Point2D, Point2D, Point2D] // [TL, TR, BR, BL]

export interface FrameQuality {
  brightness: number // 0-255
  blurScore: number // Laplacian variance (higher = sharper)
  tooDark: boolean
  tooBright: boolean
  blurry: boolean
}

export interface DetectionResult {
  detected: boolean
  corners: Quad | null // normalized in detection image pixel coordinates [0..width, 0..height]
  width: number
  height: number
  areaRatio: number
  score: number
  documentConfidence: number | null // 0-100 geometric detection confidence (separate from OCR confidence!)
  strategy: 'edges' | 'card_region' | 'none'
  partialOutOfFrame: boolean
  multipleCandidates: boolean
  quality: FrameQuality
  reason: string
}

function orderCorners(pts: Point2D[]): Quad {
  const bySum = [...pts].sort((a, b) => a.x + a.y - (b.x + b.y))
  const tl = bySum[0]
  const br = bySum[3]
  const rest = [bySum[1], bySum[2]].sort((a, b) => a.y - b.y)
  // Top-right has smaller y (or larger x - y)
  const tr = rest[0].x - rest[0].y >= rest[1].x - rest[1].y ? rest[0] : rest[1]
  const bl = tr === rest[0] ? rest[1] : rest[0]
  return [tl, tr, br, bl]
}

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function quadArea(q: Quad): number {
  let sum = 0
  for (let i = 0; i < 4; i++) {
    const a = q[i]
    const b = q[(i + 1) % 4]
    sum += a.x * b.y - b.x * a.y
  }
  return Math.abs(sum) * 0.5
}

function cross(o: Point2D, a: Point2D, b: Point2D): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
}

function isConvex(q: Quad): boolean {
  let sign = 0
  for (let i = 0; i < 4; i++) {
    const c = cross(q[i], q[(i + 1) % 4], q[(i + 2) % 4])
    if (Math.abs(c) < 1e-3) return false
    const s = c > 0 ? 1 : -1
    if (sign === 0) sign = s
    else if (sign !== s) return false
  }
  return true
}

function interiorAngleDeg(prev: Point2D, curr: Point2D, next: Point2D): number {
  const v1x = prev.x - curr.x
  const v1y = prev.y - curr.y
  const v2x = next.x - curr.x
  const v2y = next.y - curr.y
  const n1 = Math.hypot(v1x, v1y)
  const n2 = Math.hypot(v2x, v2y)
  if (n1 < 1e-5 || n2 < 1e-5) return 0
  const cosA = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (n1 * n2)))
  return (Math.acos(cosA) * 180) / Math.PI
}

function convexHull(points: Point2D[]): Point2D[] {
  if (points.length <= 3) return points
  const pts = [...points].sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y))
  const lower: Point2D[] = []
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop()
    }
    lower.push(p)
  }
  const upper: Point2D[] = []
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop()
    }
    upper.push(p)
  }
  lower.pop()
  upper.pop()
  return lower.concat(upper)
}

/** Reduce a convex polygon hull to the 4 extreme corners maximizing area. */
function simplifyHullToQuad(hull: Point2D[]): Quad | null {
  if (hull.length < 4) return null
  if (hull.length === 4) return orderCorners(hull)

  // Sample down to at most 28 evenly spaced hull vertices for fast exact search
  let pts = hull
  if (pts.length > 28) {
    const step = pts.length / 28
    pts = Array.from({ length: 28 }, (_, i) => hull[Math.floor(i * step)])
  }

  // Fast heuristic: pick the 4 extremal corners (TL, TR, BR, BL) then greedily refine
  const tl = pts.reduce((b, p) => (p.x + p.y < b.x + b.y ? p : b), pts[0])
  const br = pts.reduce((b, p) => (p.x + p.y > b.x + b.y ? p : b), pts[0])
  const tr = pts.reduce((b, p) => (p.x - p.y > b.x - b.y ? p : b), pts[0])
  const bl = pts.reduce((b, p) => (p.x - p.y < b.x - b.y ? p : b), pts[0])
  const ext = [tl, tr, br, bl]
  const unique = new Set(ext.map((p) => `${p.x},${p.y}`))
  if (unique.size === 4) {
    return orderCorners(ext)
  }

  // Fallback: maximize quadrilateral area over sampled convex hull vertices (O(n^2) rotated)
  const n = pts.length
  let bestArea = 0
  let best: Point2D[] | null = null
  for (let i = 0; i < n; i++) {
    for (let k = i + 2; k < n; k++) {
      if (i === 0 && k === n - 1) continue
      const a = pts[i]
      const c = pts[k]
      let maxPos = 0
      let maxNeg = 0
      let bPt: Point2D | null = null
      let dPt: Point2D | null = null
      for (let m = 0; m < n; m++) {
        const cr = cross(a, c, pts[m])
        if (cr > maxPos) {
          maxPos = cr
          bPt = pts[m]
        } else if (cr < maxNeg) {
          maxNeg = cr
          dPt = pts[m]
        }
      }
      if (bPt && dPt) {
        const area = (maxPos - maxNeg) * 0.5
        if (area > bestArea) {
          bestArea = area
          best = [a, bPt, c, dPt]
        }
      }
    }
  }
  return best ? orderCorners(best) : null
}

function computeQuality(gray: Uint8Array, w: number, h: number, quad: Quad | null): FrameQuality {
  let x0 = Math.floor(w * 0.15)
  let x1 = Math.floor(w * 0.85)
  let y0 = Math.floor(h * 0.15)
  let y1 = Math.floor(h * 0.85)
  if (quad) {
    x0 = Math.max(1, Math.floor(Math.min(...quad.map((p) => p.x))))
    x1 = Math.min(w - 2, Math.ceil(Math.max(...quad.map((p) => p.x))))
    y0 = Math.max(1, Math.floor(Math.min(...quad.map((p) => p.y))))
    y1 = Math.min(h - 2, Math.ceil(Math.max(...quad.map((p) => p.y))))
  }
  if (x1 <= x0 + 4 || y1 <= y0 + 4) {
    return { brightness: 0, blurScore: 0, tooDark: true, tooBright: false, blurry: true }
  }

  let sum = 0
  let lapSum = 0
  let lapSq = 0
  let count = 0
  for (let y = y0; y <= y1; y++) {
    const row = y * w
    for (let x = x0; x <= x1; x++) {
      const c = gray[row + x]
      sum += c
      if (x > 0 && x < w - 1 && y > 0 && y < h - 1) {
        const lap = gray[row - w + x] + gray[row + w + x] + gray[row + x - 1] + gray[row + x + 1] - 4 * c
        lapSum += lap
        lapSq += lap * lap
      }
      count++
    }
  }
  const brightness = count ? sum / count : 0
  const meanLap = count ? lapSum / count : 0
  const blurScore = count ? lapSq / count - meanLap * meanLap : 0

  return {
    brightness: Math.round(brightness * 10) / 10,
    blurScore: Math.round(blurScore * 10) / 10,
    tooDark: brightness < 48,
    tooBright: brightness > 248,
    blurry: blurScore < 15,
  }
}

export function detectDocumentInImageData(img: ImageData): DetectionResult {
  const w = img.width
  const h = img.height
  const totalPx = w * h
  const data = img.data

  // 1. Grayscale
  const gray = new Uint8Array(totalPx)
  for (let i = 0; i < totalPx; i++) {
    const p = i * 4
    gray[i] = (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]) | 0
  }

  // 2. 3x3 Gaussian blur (1 2 1 / 2 4 2 / 1 2 1) / 16
  const blur = new Uint8Array(totalPx)
  for (let y = 1; y < h - 1; y++) {
    const r = y * w
    for (let x = 1; x < w - 1; x++) {
      const i = r + x
      blur[i] =
        (gray[i - w - 1] +
          2 * gray[i - w] +
          gray[i - w + 1] +
          2 * gray[i - 1] +
          4 * gray[i] +
          2 * gray[i + 1] +
          gray[i + w - 1] +
          2 * gray[i + w] +
          gray[i + w + 1]) >>
        4
    }
  }

  // 3. Sobel gradient magnitude
  const mag = new Float32Array(totalPx)
  const hist = new Uint32Array(256)
  for (let y = 1; y < h - 1; y++) {
    const r = y * w
    for (let x = 1; x < w - 1; x++) {
      const i = r + x
      const gx =
        -blur[i - w - 1] +
        blur[i - w + 1] -
        2 * blur[i - 1] +
        2 * blur[i + 1] -
        blur[i + w - 1] +
        blur[i + w + 1]
      const gy =
        -blur[i - w - 1] -
        2 * blur[i - w] -
        blur[i - w + 1] +
        blur[i + w - 1] +
        2 * blur[i + w] +
        blur[i + w + 1]
      const m = Math.min(255, Math.hypot(gx, gy) * 0.35)
      mag[i] = m
      hist[m | 0]++
    }
  }

  // Adaptive threshold: top ~8% strongest edges, floored to reject flat noise
  let acc = 0
  let thresh = 45
  for (let b = 255; b >= 0; b--) {
    acc += hist[b]
    if (acc >= totalPx * 0.085) {
      thresh = Math.max(26, b)
      break
    }
  }

  const edges = new Uint8Array(totalPx)
  for (let i = 0; i < totalPx; i++) {
    if (mag[i] >= thresh) edges[i] = 1
  }

  // 4. 3x3 dilation to bridge small gaps along card borders
  const dilated = new Uint8Array(totalPx)
  for (let y = 1; y < h - 1; y++) {
    const r = y * w
    for (let x = 1; x < w - 1; x++) {
      const i = r + x
      if (
        edges[i] ||
        edges[i - 1] ||
        edges[i + 1] ||
        edges[i - w] ||
        edges[i + w] ||
        edges[i - w - 1] ||
        edges[i - w + 1] ||
        edges[i + w - 1] ||
        edges[i + w + 1]
      ) {
        dilated[i] = 1
      }
    }
  }

  // 5. Connected-component labeling on edge pixels (outer document border forms a large component)
  const visited = new Uint8Array(totalPx)
  const stack = new Int32Array(totalPx)
  interface Candidate {
    quad: Quad
    areaRatio: number
    score: number
    partial: boolean
  }
  const candidates: Candidate[] = []

  const marginX = Math.max(3, Math.round(w * 0.02))
  const marginY = Math.max(3, Math.round(h * 0.02))

  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const startIdx = y * w + x
      if (!dilated[startIdx] || visited[startIdx]) continue

      let top = 0
      stack[top++] = startIdx
      visited[startIdx] = 1

      let minX = x, maxX = x, minY = y, maxY = y
      let pxCount = 0
      const samplePts: Point2D[] = []

      while (top > 0) {
        const idx = stack[--top]
        const cy = (idx / w) | 0
        const cx = idx - cy * w
        pxCount++
        if (cx < minX) minX = cx
        if (cx > maxX) maxX = cx
        if (cy < minY) minY = cy
        if (cy > maxY) maxY = cy
        // Collect sparse boundary samples for fast convex hull
        if ((pxCount & 3) === 0 || samplePts.length < 40) {
          samplePts.push({ x: cx, y: cy })
        }

        // 4-neighbor expansion
        if (cx > 1 && dilated[idx - 1] && !visited[idx - 1]) { visited[idx - 1] = 1; stack[top++] = idx - 1 }
        if (cx < w - 2 && dilated[idx + 1] && !visited[idx + 1]) { visited[idx + 1] = 1; stack[top++] = idx + 1 }
        if (cy > 1 && dilated[idx - w] && !visited[idx - w]) { visited[idx - w] = 1; stack[top++] = idx - w }
        if (cy < h - 2 && dilated[idx + w] && !visited[idx + w]) { visited[idx + w] = 1; stack[top++] = idx + w }
      }

      const bboxAreaRatio = ((maxX - minX) * (maxY - minY)) / totalPx
      if (pxCount < 140 || bboxAreaRatio < 0.09 || bboxAreaRatio > 0.94) continue

      const hull = convexHull(samplePts)
      const quad = simplifyHullToQuad(hull)
      if (!quad || !isConvex(quad)) continue

      const area = quadArea(quad)
      const areaRatio = area / totalPx
      if (areaRatio < 0.09 || areaRatio > 0.90) continue

      // Angle validation: reject severely skewed or triangular shapes
      const angles = [0, 1, 2, 3].map((i) => interiorAngleDeg(quad[(i + 3) % 4], quad[i], quad[(i + 1) % 4]))
      if (angles.some((a) => a < 50 || a > 130)) continue

      // Aspect ratio validation (ID cards, portrait cards, A4/letters)
      const topW = dist(quad[0], quad[1])
      const botW = dist(quad[3], quad[2])
      const leftH = dist(quad[0], quad[3])
      const rightH = dist(quad[1], quad[2])
      const avgW = (topW + botW) * 0.5
      const avgH = (leftH + rightH) * 0.5
      if (avgW < 24 || avgH < 24) continue
      const ar = Math.max(avgW, avgH) / Math.min(avgW, avgH)
      if (ar < 1.05 || ar > 2.35) continue

      // Opposite sides should be reasonably parallel/similar in length
      if (Math.min(topW, botW) / Math.max(topW, botW) < 0.62) continue
      if (Math.min(leftH, rightH) / Math.max(leftH, rightH) < 0.62) continue

      const partial = quad.some((p) => p.x <= marginX || p.x >= w - marginX || p.y <= marginY || p.y >= h - marginY)

      // Score: favour larger plausible documents centered in frame with right-angle corners
      const cx = (quad[0].x + quad[1].x + quad[2].x + quad[3].x) * 0.25
      const cy = (quad[0].y + quad[1].y + quad[2].y + quad[3].y) * 0.25
      const centerDist = Math.hypot(cx - w * 0.5, cy - h * 0.5) / Math.hypot(w * 0.5, h * 0.5)
      const angleErr = angles.reduce((s, a) => s + Math.abs(90 - a), 0) / 160 // 0 = perfect rectangle
      const arBonus = Math.abs(ar - 1.586) < 0.35 ? 0.12 : 0 // Aadhaar/ID-1 ratio bonus
      const score = areaRatio * 0.65 + (1 - centerDist) * 0.22 + (1 - Math.min(1, angleErr)) * 0.18 + arBonus - (partial ? 0.18 : 0)

      candidates.push({ quad, areaRatio, score, partial })
    }
  }

  let strategy: 'edges' | 'card_region' | 'none' = candidates.length > 0 ? 'edges' : 'none'

  // Strategy B: Bright low-saturation card-region fallback for busy indoor laptop webcam backgrounds.
  // Physical Aadhaar cards are predominantly light/white with low saturation.
  if (candidates.length === 0) {
    const lumHist = new Uint32Array(256)
    for (let i = 0; i < totalPx; i++) lumHist[gray[i]]++
    let p75 = 160
    let accL = 0
    for (let b = 0; b < 256; b++) {
      accL += lumHist[b]
      if (accL >= totalPx * 0.65) { p75 = b; break }
    }
    const cardThresh = Math.max(125, Math.min(205, p75))
    const mask = new Uint8Array(totalPx)
    for (let i = 0; i < totalPx; i++) {
      const p = i * 4
      const r = data[p], g = data[p + 1], b = data[p + 2]
      const mx = Math.max(r, g, b)
      const mn = Math.min(r, g, b)
      const sat = mx > 0 ? (mx - mn) / mx : 0
      if (gray[i] >= cardThresh && sat <= 0.34) mask[i] = 1
    }

    // Light 3x3 erosion to break thin bridges to hands/background bright streaks
    const eroded = new Uint8Array(totalPx)
    for (let y = 1; y < h - 1; y++) {
      const row = y * w
      for (let x = 1; x < w - 1; x++) {
        const i = row + x
        if (mask[i] && mask[i - 1] && mask[i + 1] && mask[i - w] && mask[i + w]) {
          eroded[i] = 1
        }
      }
    }

    const vis2 = new Uint8Array(totalPx)
    for (let y = 2; y < h - 2; y++) {
      for (let x = 2; x < w - 2; x++) {
        const sIdx = y * w + x
        if (!eroded[sIdx] || vis2[sIdx]) continue
        let top = 0
        stack[top++] = sIdx
        vis2[sIdx] = 1
        let minX = x, maxX = x, minY = y, maxY = y
        let pxCount = 0
        const boundaryPts: Point2D[] = []
        while (top > 0) {
          const idx = stack[--top]
          const cy = (idx / w) | 0
          const cx = idx - cy * w
          pxCount++
          if (cx < minX) minX = cx
          if (cx > maxX) maxX = cx
          if (cy < minY) minY = cy
          if (cy > maxY) maxY = cy
          const isBorder =
            cx <= 2 || cx >= w - 3 || cy <= 2 || cy >= h - 3 ||
            !eroded[idx - 1] || !eroded[idx + 1] || !eroded[idx - w] || !eroded[idx + w]
          if (isBorder && (boundaryPts.length < 180 || (pxCount & 1) === 0)) {
            boundaryPts.push({ x: cx, y: cy })
          }
          if (cx > 1 && eroded[idx - 1] && !vis2[idx - 1]) { vis2[idx - 1] = 1; stack[top++] = idx - 1 }
          if (cx < w - 2 && eroded[idx + 1] && !vis2[idx + 1]) { vis2[idx + 1] = 1; stack[top++] = idx + 1 }
          if (cy > 1 && eroded[idx - w] && !vis2[idx - w]) { vis2[idx - w] = 1; stack[top++] = idx - w }
          if (cy < h - 2 && eroded[idx + w] && !vis2[idx + w]) { vis2[idx + w] = 1; stack[top++] = idx + w }
        }
        const areaR = pxCount / totalPx
        if (areaR < 0.08 || areaR > 0.85 || boundaryPts.length < 20) continue
        const hull = convexHull(boundaryPts)
        const quad = simplifyHullToQuad(hull)
        if (!quad || !isConvex(quad)) continue
        const qArea = quadArea(quad)
        const qRatio = qArea / totalPx
        // Reject blob shapes that don't fill their fitted quadrilateral (solidity check)
        const fillRatio = pxCount / Math.max(qArea, 1)
        if (fillRatio < 0.72 || qRatio < 0.09 || qRatio > 0.85) continue
        const angles = [0, 1, 2, 3].map((i) => interiorAngleDeg(quad[(i + 3) % 4], quad[i], quad[(i + 1) % 4]))
        if (angles.some((a) => a < 50 || a > 130)) continue
        const topW = dist(quad[0], quad[1])
        const botW = dist(quad[3], quad[2])
        const leftH = dist(quad[0], quad[3])
        const rightH = dist(quad[1], quad[2])
        const avgW = (topW + botW) * 0.5
        const avgH = (leftH + rightH) * 0.5
        const ar = Math.max(avgW, avgH) / Math.max(Math.min(avgW, avgH), 1)
        if (ar < 1.05 || ar > 2.35) continue
        if (Math.min(topW, botW) / Math.max(topW, botW, 1) < 0.62) continue
        if (Math.min(leftH, rightH) / Math.max(leftH, rightH, 1) < 0.62) continue
        const partial = quad.some((p) => p.x <= marginX || p.x >= w - marginX || p.y <= marginY || p.y >= h - marginY)
        const cx = (quad[0].x + quad[1].x + quad[2].x + quad[3].x) * 0.25
        const cy = (quad[0].y + quad[1].y + quad[2].y + quad[3].y) * 0.25
        const centerDist = Math.hypot(cx - w * 0.5, cy - h * 0.5) / Math.hypot(w * 0.5, h * 0.5)
        const angleErr = angles.reduce((s, a) => s + Math.abs(90 - a), 0) / 160
        const arBonus = Math.abs(ar - 1.586) < 0.35 ? 0.12 : 0
        const score = qRatio * 0.5 + fillRatio * 0.22 + (1 - centerDist) * 0.18 + (1 - Math.min(1, angleErr)) * 0.15 + arBonus - (partial ? 0.18 : 0)
        candidates.push({ quad, areaRatio: qRatio, score, partial })
      }
    }
    if (candidates.length > 0) strategy = 'card_region'
  }

  candidates.sort((a, b) => b.score - a.score)
  const best = candidates[0] ?? null
  const multipleCandidates =
    candidates.length >= 2 && candidates[1].score > best.score * 0.82 && candidates[1].areaRatio >= 0.14

  const quality = computeQuality(gray, w, h, best?.quad ?? null)

  if (!best) {
    return {
      detected: false,
      corners: null,
      width: w,
      height: h,
      areaRatio: 0,
      score: 0,
      documentConfidence: null,
      strategy: 'none',
      partialOutOfFrame: false,
      multipleCandidates: false,
      quality,
      reason: 'Hold the Aadhaar card flat inside the camera view.',
    }
  }

  // Honest geometric detection confidence (distinct from OCR engine confidence!)
  const docConf = Math.max(0, Math.min(100, Math.round(Math.min(1, best.score / 0.85) * 100)))

  let reason = 'Document detected. Hold steady.'
  if (best.partial) reason = 'Move the document slightly back so all four corners fit inside the frame.'
  else if (multipleCandidates) reason = 'Multiple objects detected — hold only the Aadhaar card in view.'
  else if (quality.tooDark) reason = 'Lighting is too dark — move to brighter light.'
  else if (quality.tooBright) reason = 'Too much glare — tilt the document slightly.'
  else if (quality.blurry) reason = 'Image is blurry — hold steady to focus.'

  return {
    detected: true,
    corners: best.quad,
    width: w,
    height: h,
    areaRatio: Math.round(best.areaRatio * 1000) / 1000,
    score: Math.round(best.score * 1000) / 1000,
    documentConfidence: docConf,
    strategy,
    partialOutOfFrame: best.partial,
    multipleCandidates,
    quality,
    reason,
  }
}
