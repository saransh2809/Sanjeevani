/**
 * Exponential smoothing & multi-frame stability tracker for automatic document capture.
 */

import type { DetectionResult, Quad } from './documentDetector'

export interface StabilityState {
  smoothedCorners: Quad | null
  stableFrames: number
  requiredFrames: number
  progress: number // 0..1
  isStable: boolean
  shouldCapture: boolean
  status: 'searching' | 'detected' | 'unstable' | 'ready'
}

export class DocumentStabilityTracker {
  private smoothed: Quad | null = null
  private lastRaw: Quad | null = null
  private stableFrames = 0
  private readonly requiredFrames: number
  private readonly maxShiftRatio: number
  private readonly alpha: number

  constructor(requiredFrames = 6, maxShiftRatio = 0.032, alpha = 0.35) {
    this.requiredFrames = requiredFrames
    this.maxShiftRatio = maxShiftRatio
    this.alpha = alpha
  }

  reset(): void {
    this.smoothed = null
    this.lastRaw = null
    this.stableFrames = 0
  }

  update(result: DetectionResult): StabilityState {
    if (!result.detected || !result.corners) {
      this.smoothed = null
      this.lastRaw = null
      this.stableFrames = Math.max(0, this.stableFrames - 1)
      return {
        smoothedCorners: null,
        stableFrames: 0,
        requiredFrames: this.requiredFrames,
        progress: 0,
        isStable: false,
        shouldCapture: false,
        status: 'searching',
      }
    }

    const next = result.corners
    if (!this.smoothed) {
      this.smoothed = next.map((p) => ({ ...p })) as Quad
    } else {
      this.smoothed = next.map((p, i) => ({
        x: this.smoothed![i].x * (1 - this.alpha) + p.x * this.alpha,
        y: this.smoothed![i].y * (1 - this.alpha) + p.y * this.alpha,
      })) as Quad
    }

    const diag = Math.hypot(result.width, result.height)
    let maxShift = 0
    if (this.lastRaw) {
      for (let i = 0; i < 4; i++) {
        const d = Math.hypot(next[i].x - this.lastRaw[i].x, next[i].y - this.lastRaw[i].y)
        if (d > maxShift) maxShift = d
      }
    }
    this.lastRaw = next.map((p) => ({ ...p })) as Quad

    const qualityOk =
      !result.partialOutOfFrame &&
      !result.multipleCandidates &&
      !result.quality.tooDark &&
      !result.quality.tooBright &&
      !result.quality.blurry

    const steady = maxShift / Math.max(diag, 1) <= this.maxShiftRatio

    if (steady && qualityOk) {
      this.stableFrames = Math.min(this.requiredFrames, this.stableFrames + 1)
    } else if (!steady) {
      this.stableFrames = 0
    } else {
      this.stableFrames = Math.max(0, this.stableFrames - 1)
    }

    const progress = Math.min(1, this.stableFrames / this.requiredFrames)
    const shouldCapture = this.stableFrames >= this.requiredFrames
    const status = shouldCapture ? 'ready' : !steady ? 'unstable' : 'detected'

    return {
      smoothedCorners: this.smoothed,
      stableFrames: this.stableFrames,
      requiredFrames: this.requiredFrames,
      progress,
      isStable: steady && qualityOk,
      shouldCapture,
      status,
    }
  }
}
