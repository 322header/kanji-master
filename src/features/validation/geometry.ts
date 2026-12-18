import type { Point } from '@/features/kanji/types'

export function dist(a: Point, b: Point): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return Math.hypot(dx, dy)
}

export function pathLength(points: Point[]): number {
  let total = 0
  for (let i = 1; i < points.length; i++) {
    total += dist(points[i - 1]!, points[i]!)
  }
  return total
}

export function directionAngle(start: Point, end: Point): number {
  return Math.atan2(end.y - start.y, end.x - start.x)
}

/** Smallest absolute angle difference in radians, range [0, π]. */
export function angleDiff(a: number, b: number): number {
  let d = Math.abs(a - b) % (Math.PI * 2)
  if (d > Math.PI) d = Math.PI * 2 - d
  return d
}

export function lerpPoint(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}

export function resample(points: Point[], count: number): Point[] {
  if (points.length === 0) return []
  if (points.length === 1 || count <= 1) {
    return Array.from({ length: count }, () => ({ ...points[0]! }))
  }

  const total = pathLength(points)
  if (total === 0) {
    return Array.from({ length: count }, () => ({ ...points[0]! }))
  }

  const result: Point[] = [{ ...points[0]! }]
  const step = total / (count - 1)
  let pos = 0
  let i = 0
  let a = { ...points[0]! }

  while (result.length < count - 1) {
    if (i >= points.length - 1) break
    const b = points[i + 1]!
    const seg = dist(a, b)
    if (seg < 1e-9) {
      i++
      a = { ...points[i]! }
      continue
    }
    const target = result.length * step
    const remainOnSeg = seg
    const need = target - pos
    if (need <= remainOnSeg) {
      const t = need / seg
      const p = lerpPoint(a, b, t)
      result.push(p)
      a = p
      pos = target
    } else {
      pos += remainOnSeg
      i++
      a = { ...b }
    }
  }

  result.push({ ...points[points.length - 1]! })
  while (result.length < count) {
    result.push({ ...points[points.length - 1]! })
  }
  return result
}

/** Bounding box size used for proportional tolerances. */
export function bbox(points: Point[]): { minX: number; minY: number; maxX: number; maxY: number; w: number; h: number } {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of points) {
    minX = Math.min(minX, p.x)
    minY = Math.min(minY, p.y)
    maxX = Math.max(maxX, p.x)
    maxY = Math.max(maxY, p.y)
  }
  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, w: 0, h: 0 }
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY }
}

export function centroid(points: Point[]): Point {
  if (points.length === 0) return { x: 0, y: 0 }
  let x = 0
  let y = 0
  for (const p of points) {
    x += p.x
    y += p.y
  }
  return { x: x / points.length, y: y / points.length }
}

/**
 * Normalize a stroke polyline into a unit-ish space while preserving aspect,
 * then map into comparable coordinates. Used for geometry comparison after
 * allowing overall handwriting scale differences.
 */
export function normalizeStroke(points: Point[], targetLen = 64): Point[] {
  const sampled = resample(points, targetLen)
  const box = bbox(sampled)
  const scale = Math.max(box.w, box.h, 1)
  return sampled.map((p) => ({
    x: (p.x - box.minX) / scale,
    y: (p.y - box.minY) / scale,
  }))
}

/** Average point-to-point distance after resampling both paths to n points. */
export function averagePointDistance(a: Point[], b: Point[], n = 32): number {
  const ra = resample(a, n)
  const rb = resample(b, n)
  let sum = 0
  for (let i = 0; i < n; i++) {
    sum += dist(ra[i]!, rb[i]!)
  }
  return sum / n
}

/**
 * Dynamic Time Warping distance between two polylines (Euclidean).
 * Returns average cost (total / path length) for scale-friendly scoring.
 */
export function dtwDistance(a: Point[], b: Point[]): number {
  const n = a.length
  const m = b.length
  if (n === 0 || m === 0) return Infinity

  const prev = new Float64Array(m + 1).fill(Infinity)
  const curr = new Float64Array(m + 1)
  prev[0] = 0

  for (let i = 1; i <= n; i++) {
    curr[0] = Infinity
    for (let j = 1; j <= m; j++) {
      const cost = dist(a[i - 1]!, b[j - 1]!)
      curr[j] = cost + Math.min(prev[j]!, curr[j - 1]!, prev[j - 1]!)
    }
    prev.set(curr)
  }

  return prev[m]! / (n + m)
}

/** Discrete Hausdorff distance between point sets. */
export function hausdorffDistance(a: Point[], b: Point[]): number {
  if (a.length === 0 || b.length === 0) return Infinity

  const directed = (from: Point[], to: Point[]) => {
    let maxMin = 0
    for (const p of from) {
      let best = Infinity
      for (const q of to) {
        best = Math.min(best, dist(p, q))
      }
      maxMin = Math.max(maxMin, best)
    }
    return maxMin
  }

  return Math.max(directed(a, b), directed(b, a))
}

export function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}

/** Map error magnitude to 0–100 score using soft threshold. */
export function scoreFromError(error: number, soft: number, hard: number): number {
  if (error <= soft) return 100
  if (error >= hard) return 0
  return Math.round(100 * (1 - (error - soft) / (hard - soft)))
}
