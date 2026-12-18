import type {
  Point,
  StrokeData,
  StrokeScoreBreakdown,
  StrokeValidationResult,
  UserStroke,
} from '@/features/kanji/types'
import {
  angleDiff,
  averagePointDistance,
  bbox,
  centroid,
  directionAngle,
  dist,
  dtwDistance,
  hausdorffDistance,
  normalizeStroke,
  pathLength,
  resample,
  scoreFromError,
} from './geometry'

const PASS_THRESHOLD = 62

export function validateStroke(
  reference: StrokeData,
  user: UserStroke,
  options?: { viewBox?: number },
): StrokeValidationResult {
  const viewBox = options?.viewBox ?? 109
  const issues: string[] = []
  const userPoints = user.points

  if (userPoints.length < 2) {
    return {
      strokeIndex: reference.index,
      passed: false,
      score: 0,
      breakdown: {
        startPoint: 0,
        endPoint: 0,
        direction: 0,
        length: 0,
        geometry: 0,
        proportions: 0,
      },
      issues: ['черта_слишком_короткая'],
    }
  }

  const refStart = reference.startPoint
  const refEnd = reference.endPoint
  const userStart = userPoints[0]!
  const userEnd = userPoints[userPoints.length - 1]!

  const refLen = Math.max(reference.length, pathLength(reference.samples), 1)
  const userLen = pathLength(userPoints)
  const tol = Math.max(viewBox * 0.08, refLen * 0.18)

  const startErr = dist(userStart, refStart)
  const endErr = dist(userEnd, refEnd)
  const startPoint = scoreFromError(startErr, tol * 0.45, tol * 1.6)
  const endPoint = scoreFromError(endErr, tol * 0.45, tol * 1.6)
  if (startPoint < 50) issues.push('неверная_начальная_точка')
  if (endPoint < 50) issues.push('неверная_конечная_точка')

  const refAngle = reference.directionAngle
  const userAngle = directionAngle(userStart, userEnd)
  const dirErr = angleDiff(refAngle, userAngle)
  // Reversed stroke (~π) is a critical failure.
  const reversePenalty = dirErr > Math.PI * 0.75
  const direction = reversePenalty
    ? Math.min(20, scoreFromError(dirErr, 0.25, Math.PI))
    : scoreFromError(dirErr, 0.28, 1.25)
  if (reversePenalty) issues.push('обратное_направление')
  else if (direction < 55) issues.push('неверный_угол')

  const lengthRatio = userLen / refLen
  const lengthErr = Math.abs(Math.log(Math.max(lengthRatio, 0.05)))
  const length = scoreFromError(lengthErr, 0.2, 0.95)
  if (length < 50) {
    issues.push(lengthRatio < 1 ? 'слишком_короткая_черта' : 'слишком_длинная_черта')
  }

  const refNorm = normalizeStroke(reference.samples, 40)
  const userNorm = normalizeStroke(userPoints, 40)
  const dtw = dtwDistance(refNorm, userNorm)
  const haus = hausdorffDistance(refNorm, userNorm)
  const avg = averagePointDistance(refNorm, userNorm, 40)
  const geometryError = dtw * 0.5 + haus * 0.3 + avg * 0.2
  const geometry = scoreFromError(geometryError, 0.045, 0.28)
  if (geometry < 50) issues.push('неверная_геометрия')

  // Proportions: relative position of stroke centroid and span inside the glyph box.
  const refBox = bbox(reference.samples)
  const userBox = bbox(userPoints)
  const refC = centroid(reference.samples)
  const userC = centroid(userPoints)
  const centerErr = dist(refC, userC) / viewBox
  const spanRef = Math.max(refBox.w, refBox.h, 1)
  const spanUser = Math.max(userBox.w, userBox.h, 1)
  const spanErr = Math.abs(Math.log(spanUser / spanRef))
  const proportions = Math.round(
    scoreFromError(centerErr, 0.05, 0.28) * 0.55 + scoreFromError(spanErr, 0.18, 0.9) * 0.45,
  )
  if (proportions < 50) issues.push('неверные_пропорции')

  const breakdown: StrokeScoreBreakdown = {
    startPoint,
    endPoint,
    direction,
    length,
    geometry,
    proportions,
  }

  // Direction and geometry are weighted higher — wrong process must not score high.
  const score = Math.round(
    breakdown.startPoint * 0.14 +
      breakdown.endPoint * 0.14 +
      breakdown.direction * 0.24 +
      breakdown.length * 0.1 +
      breakdown.geometry * 0.26 +
      breakdown.proportions * 0.12,
  )

  return {
    strokeIndex: reference.index,
    passed: score >= PASS_THRESHOLD && !reversePenalty,
    score,
    breakdown,
    issues,
  }
}

/** Build a near-perfect user stroke from reference samples (for tests). */
export function perfectUserStroke(reference: StrokeData, jitter = 0): UserStroke {
  const points = reference.samples.map((p) => ({
    x: p.x + (jitter ? (Math.random() - 0.5) * jitter : 0),
    y: p.y + (jitter ? (Math.random() - 0.5) * jitter : 0),
  }))
  return { points }
}

export function reverseUserStroke(reference: StrokeData): UserStroke {
  return { points: [...reference.samples].reverse().map((p) => ({ ...p })) }
}

export function shiftUserStroke(reference: StrokeData, dx: number, dy: number): UserStroke {
  return {
    points: reference.samples.map((p) => ({ x: p.x + dx, y: p.y + dy })),
  }
}

export function scaleUserStroke(reference: StrokeData, factor: number): UserStroke {
  const c = centroid(reference.samples)
  return {
    points: reference.samples.map((p) => ({
      x: c.x + (p.x - c.x) * factor,
      y: c.y + (p.y - c.y) * factor,
    })),
  }
}

export function shortenUserStroke(reference: StrokeData, keepRatio: number): UserStroke {
  const n = Math.max(2, Math.floor(reference.samples.length * keepRatio))
  return { points: resample(reference.samples, n).slice(0, Math.max(2, Math.floor(n * keepRatio) || 2)) }
}

export function wrongAngleStroke(reference: StrokeData, extraRadians: number): UserStroke {
  const start = reference.startPoint
  const len = Math.max(reference.length, 10)
  const angle = reference.directionAngle + extraRadians
  const points: Point[] = []
  const steps = 24
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    points.push({
      x: start.x + Math.cos(angle) * len * t,
      y: start.y + Math.sin(angle) * len * t,
    })
  }
  return { points }
}
