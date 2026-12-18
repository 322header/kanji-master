import type { Point } from '@/features/kanji/types'
import { dist, pathLength, resample } from './geometry'

function cubicPoint(
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point,
  t: number,
): Point {
  const mt = 1 - t
  const mt2 = mt * mt
  const t2 = t * t
  return {
    x: mt2 * mt * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t2 * t * p3.x,
    y: mt2 * mt * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t2 * t * p3.y,
  }
}

function quadPoint(p0: Point, p1: Point, p2: Point, t: number): Point {
  const mt = 1 - t
  return {
    x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
    y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
  }
}

function tokenizePath(d: string): string[] {
  // SVG allows omitted separators before +/-, e.g. "0.8-0.05" → 0.8, -0.05
  return (
    d.match(/[MmZzLlHhVvCcSsQqTtAa]|[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g) ??
    []
  )
}

/**
 * Sample an SVG path `d` attribute into a polyline (KanjiVG uses mostly
 * absolute M + relative cubic c segments).
 */
export function sampleSvgPath(d: string, samplesPerCurve = 20): Point[] {
  const tokens = tokenizePath(d)
  const points: Point[] = []
  let i = 0
  let cx = 0
  let cy = 0
  let startX = 0
  let startY = 0
  let lastCubic: Point | null = null
  let lastQuad: Point | null = null

  const readNum = () => {
    const v = Number(tokens[i++])
    if (!Number.isFinite(v)) throw new Error(`Invalid path number near: ${tokens[i - 1]}`)
    return v
  }

  const push = (p: Point) => {
    const last = points[points.length - 1]
    if (!last || dist(last, p) > 0.01) points.push(p)
  }

  while (i < tokens.length) {
    const cmd = tokens[i++]!
    const relative = cmd === cmd.toLowerCase()
    const c = cmd.toUpperCase()

    if (c === 'M') {
      let first = true
      while (i < tokens.length && !/^[A-Za-z]$/.test(tokens[i]!)) {
        const x = readNum()
        const y = readNum()
        cx = relative && !first ? cx + x : relative ? cx + x : x
        cy = relative && !first ? cy + y : relative ? cy + y : y
        // After first pair, subsequent pairs are treated as LineTo
        if (first) {
          startX = cx
          startY = cy
          push({ x: cx, y: cy })
          first = false
        } else {
          push({ x: cx, y: cy })
        }
        lastCubic = null
        lastQuad = null
      }
    } else if (c === 'L') {
      while (i < tokens.length && !/^[A-Za-z]$/.test(tokens[i]!)) {
        const x = readNum()
        const y = readNum()
        cx = relative ? cx + x : x
        cy = relative ? cy + y : y
        push({ x: cx, y: cy })
        lastCubic = null
        lastQuad = null
      }
    } else if (c === 'H') {
      while (i < tokens.length && !/^[A-Za-z]$/.test(tokens[i]!)) {
        const x = readNum()
        cx = relative ? cx + x : x
        push({ x: cx, y: cy })
        lastCubic = null
        lastQuad = null
      }
    } else if (c === 'V') {
      while (i < tokens.length && !/^[A-Za-z]$/.test(tokens[i]!)) {
        const y = readNum()
        cy = relative ? cy + y : y
        push({ x: cx, y: cy })
        lastCubic = null
        lastQuad = null
      }
    } else if (c === 'C') {
      while (i < tokens.length && !/^[A-Za-z]$/.test(tokens[i]!)) {
        let x1 = readNum()
        let y1 = readNum()
        let x2 = readNum()
        let y2 = readNum()
        let x = readNum()
        let y = readNum()
        if (relative) {
          x1 += cx
          y1 += cy
          x2 += cx
          y2 += cy
          x += cx
          y += cy
        }
        const p0 = { x: cx, y: cy }
        const p1 = { x: x1, y: y1 }
        const p2 = { x: x2, y: y2 }
        const p3 = { x, y }
        for (let s = 1; s <= samplesPerCurve; s++) {
          push(cubicPoint(p0, p1, p2, p3, s / samplesPerCurve))
        }
        lastCubic = p2
        lastQuad = null
        cx = x
        cy = y
      }
    } else if (c === 'S') {
      while (i < tokens.length && !/^[A-Za-z]$/.test(tokens[i]!)) {
        let x2 = readNum()
        let y2 = readNum()
        let x = readNum()
        let y = readNum()
        if (relative) {
          x2 += cx
          y2 += cy
          x += cx
          y += cy
        }
        const x1 = lastCubic ? 2 * cx - lastCubic.x : cx
        const y1 = lastCubic ? 2 * cy - lastCubic.y : cy
        const p0 = { x: cx, y: cy }
        const p1 = { x: x1, y: y1 }
        const p2 = { x: x2, y: y2 }
        const p3 = { x, y }
        for (let s = 1; s <= samplesPerCurve; s++) {
          push(cubicPoint(p0, p1, p2, p3, s / samplesPerCurve))
        }
        lastCubic = p2
        lastQuad = null
        cx = x
        cy = y
      }
    } else if (c === 'Q') {
      while (i < tokens.length && !/^[A-Za-z]$/.test(tokens[i]!)) {
        let x1 = readNum()
        let y1 = readNum()
        let x = readNum()
        let y = readNum()
        if (relative) {
          x1 += cx
          y1 += cy
          x += cx
          y += cy
        }
        const p0 = { x: cx, y: cy }
        const p1 = { x: x1, y: y1 }
        const p2 = { x, y }
        for (let s = 1; s <= samplesPerCurve; s++) {
          push(quadPoint(p0, p1, p2, s / samplesPerCurve))
        }
        lastQuad = p1
        lastCubic = null
        cx = x
        cy = y
      }
    } else if (c === 'T') {
      while (i < tokens.length && !/^[A-Za-z]$/.test(tokens[i]!)) {
        let x = readNum()
        let y = readNum()
        if (relative) {
          x += cx
          y += cy
        }
        const reflectX: number = lastQuad ? 2 * cx - lastQuad.x : cx
        const reflectY: number = lastQuad ? 2 * cy - lastQuad.y : cy
        const p0: Point = { x: cx, y: cy }
        const p1: Point = { x: reflectX, y: reflectY }
        const p2: Point = { x, y }
        for (let s = 1; s <= samplesPerCurve; s++) {
          push(quadPoint(p0, p1, p2, s / samplesPerCurve))
        }
        lastQuad = p1
        lastCubic = null
        cx = x
        cy = y
      }
    } else if (c === 'Z') {
      cx = startX
      cy = startY
      push({ x: cx, y: cy })
      lastCubic = null
      lastQuad = null
    } else if (c === 'A') {
      // KanjiVG rarely uses arcs; approximate with endpoint only.
      while (i < tokens.length && !/^[A-Za-z]$/.test(tokens[i]!)) {
        readNum()
        readNum()
        readNum()
        readNum()
        readNum()
        const x = readNum()
        const y = readNum()
        cx = relative ? cx + x : x
        cy = relative ? cy + y : y
        push({ x: cx, y: cy })
        lastCubic = null
        lastQuad = null
      }
    } else {
      throw new Error(`Unsupported SVG path command: ${cmd}`)
    }
  }

  return points
}

export function denseSamplePath(d: string, targetPoints = 48): Point[] {
  const raw = sampleSvgPath(d, 24)
  if (raw.length <= 1) return raw
  if (pathLength(raw) < 0.5) return raw
  return resample(raw, targetPoints)
}
