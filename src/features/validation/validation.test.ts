import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { KanjiEntry, UserStroke } from '@/features/kanji/types'
import {
  perfectUserStroke,
  reverseUserStroke,
  scaleUserStroke,
  shiftUserStroke,
  validateStroke,
  wrongAngleStroke,
} from './scoreStroke'
import { validateKanji } from './validateKanji'
import { denseSamplePath, sampleSvgPath } from './svgPath'
import { angleDiff, directionAngle, dtwDistance, pathLength } from './geometry'

const here = dirname(fileURLToPath(import.meta.url))

function loadDb(): KanjiEntry[] {
  const raw = JSON.parse(
    readFileSync(resolve(here, '../../../public/data/kanji-db.json'), 'utf8'),
  )
  return raw.kanji as KanjiEntry[]
}

function get(char: string): KanjiEntry {
  const k = loadDb().find((x) => x.character === char)
  if (!k) throw new Error(`Missing seed kanji ${char}`)
  return k
}

describe('svgPath sampling', () => {
  it('samples KanjiVG cubic paths with correct endpoints', () => {
    const d =
      'M11,54.25c3.19,0.62,6.25,0.75,9.73,0.5c20.64-1.5,50.39-5.12,68.58-5.24c3.6-0.02,5.77,0.24,7.57,0.49'
    const pts = sampleSvgPath(d)
    expect(pts.length).toBeGreaterThan(10)
    expect(pts[0]!.x).toBeCloseTo(11, 0)
    expect(pts[0]!.y).toBeCloseTo(54.25, 0)
    expect(pts[pts.length - 1]!.x).toBeGreaterThan(90)
  })

  it('denseSamplePath returns fixed length', () => {
    const d = 'M10,10c10,0,20,0,30,0'
    expect(denseSamplePath(d, 32)).toHaveLength(32)
  })
})

describe('geometry helpers', () => {
  it('detects reverse direction via angleDiff', () => {
    expect(angleDiff(0, Math.PI)).toBeCloseTo(Math.PI, 5)
    expect(angleDiff(0, 0.1)).toBeLessThan(0.2)
  })

  it('dtw is low for identical paths', () => {
    const a = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 20, y: 0 },
    ]
    expect(dtwDistance(a, a)).toBeLessThan(0.01)
  })
})

describe('per-stroke validation', () => {
  it('perfect stroke scores high', () => {
    const ichi = get('一')
    const result = validateStroke(ichi.strokes[0]!, perfectUserStroke(ichi.strokes[0]!))
    expect(result.score).toBeGreaterThanOrEqual(90)
    expect(result.passed).toBe(true)
  })

  it('small natural jitter still passes', () => {
    const ki = get('木')
    const stroke = ki.strokes[0]!
    // Deterministic mild offset along the stroke, not random.
    const user: UserStroke = {
      points: stroke.samples.map((p, i) => ({
        x: p.x + (i % 2 === 0 ? 1.2 : -1.2),
        y: p.y + (i % 3 === 0 ? 1.0 : -0.8),
      })),
    }
    const result = validateStroke(stroke, user)
    expect(result.score).toBeGreaterThanOrEqual(70)
    expect(result.passed).toBe(true)
  })

  it('wrong start point scores lower', () => {
    const hi = get('日')
    const stroke = hi.strokes[0]!
    const user = shiftUserStroke(stroke, 28, 28)
    const result = validateStroke(stroke, user)
    expect(result.breakdown.startPoint).toBeLessThan(55)
    expect(result.score).toBeLessThan(85)
  })

  it('wrong end point is detected', () => {
    const hi = get('日')
    const stroke = hi.strokes[0]!
    const pts = stroke.samples.map((p) => ({ ...p }))
    pts[pts.length - 1] = { x: pts[pts.length - 1]!.x + 35, y: pts[pts.length - 1]!.y - 20 }
    const result = validateStroke(stroke, { points: pts })
    expect(result.breakdown.endPoint).toBeLessThan(70)
  })

  it('reversed direction fails hard', () => {
    const hito = get('人')
    const stroke = hito.strokes[0]!
    const result = validateStroke(stroke, reverseUserStroke(stroke))
    expect(result.breakdown.direction).toBeLessThan(25)
    expect(result.passed).toBe(false)
    expect(result.issues).toContain('обратное_направление')
    expect(result.score).toBeLessThan(55)
  })

  it('wrong angle is penalized', () => {
    const yama = get('山')
    const stroke = yama.strokes[0]!
    const result = validateStroke(stroke, wrongAngleStroke(stroke, Math.PI / 2))
    expect(result.breakdown.direction).toBeLessThan(55)
    expect(result.score).toBeLessThan(75)
  })

  it('wrong length is penalized', () => {
    const san = get('三')
    const stroke = san.strokes[0]!
    const result = validateStroke(stroke, scaleUserStroke(stroke, 0.35))
    expect(result.breakdown.length).toBeLessThan(60)
  })

  it('stretched proportions lower proportion score', () => {
    const mizu = get('水')
    const stroke = mizu.strokes[0]!
    const c = stroke.samples[Math.floor(stroke.samples.length / 2)]!
    const user: UserStroke = {
      points: stroke.samples.map((p) => ({
        x: c.x + (p.x - c.x) * 1.9,
        y: c.y + (p.y - c.y) * 0.45,
      })),
    }
    const result = validateStroke(stroke, user)
    expect(result.breakdown.proportions).toBeLessThan(85)
  })
})

describe('full kanji validation', () => {
  it('perfect writing of 日 scores high', () => {
    const hi = get('日')
    expect(hi.strokeCount).toBe(4)
    const user = hi.strokes.map((s) => perfectUserStroke(s))
    const result = validateKanji(hi, user)
    expect(result.overallScore).toBeGreaterThanOrEqual(90)
    expect(result.orderScore).toBe(100)
    expect(result.correctStrokeCount).toBe(4)
  })

  it('wrong stroke order is detected', () => {
    const hi = get('日')
    const user = [
      perfectUserStroke(hi.strokes[1]!),
      perfectUserStroke(hi.strokes[0]!),
      perfectUserStroke(hi.strokes[2]!),
      perfectUserStroke(hi.strokes[3]!),
    ]
    const result = validateKanji(hi, user)
    expect(result.orderIssues).toContain('неверный_порядок')
    expect(result.overallScore).toBeLessThan(80)
  })

  it('missing stroke lowers score', () => {
    const ki = get('木')
    const user = ki.strokes.slice(0, 2).map((s) => perfectUserStroke(s))
    const result = validateKanji(ki, user)
    expect(result.orderIssues).toContain('пропущены_черты')
    expect(result.overallScore).toBeLessThan(75)
  })

  it('extra stroke lowers score', () => {
    const ki = get('木')
    const user = [
      ...ki.strokes.map((s) => perfectUserStroke(s)),
      perfectUserStroke(ki.strokes[0]!),
    ]
    const result = validateKanji(ki, user)
    expect(result.orderIssues).toContain('лишние_черты')
    expect(result.overallScore).toBeLessThan(90)
  })

  it('single-stroke merge of multi-stroke kanji fails', () => {
    const kawa = get('川')
    const merged: UserStroke = {
      points: kawa.strokes.flatMap((s) => s.samples),
    }
    const result = validateKanji(kawa, [merged])
    expect(result.orderIssues).toContain('слияние_черт')
    expect(result.overallScore).toBeLessThan(40)
  })

  it('obviously wrong symbol does not score high by image similarity alone', () => {
    const hi = get('日')
    const hito = get('人')
    const user = hito.strokes.map((s) => perfectUserStroke(s))
    // Pad/truncate to 日 stroke count with wrong geometry
    while (user.length < hi.strokeCount) {
      user.push(perfectUserStroke(hito.strokes[0]!))
    }
    const result = validateKanji(hi, user.slice(0, hi.strokeCount))
    expect(result.overallScore).toBeLessThan(55)
  })

  it('covers diverse seed kanji stroke counts', () => {
    const chars = ['一', '口', '日', '木', '山', '川', '人', '小', '水', '女']
    for (const ch of chars) {
      const k = get(ch)
      expect(k.strokes.length).toBeGreaterThan(0)
      expect(k.strokes.length).toBe(k.strokeCount)
      const result = validateKanji(
        k,
        k.strokes.map((s) => perfectUserStroke(s)),
      )
      expect(result.overallScore).toBeGreaterThanOrEqual(90)
      expect(directionAngle(k.strokes[0]!.startPoint, k.strokes[0]!.endPoint)).toBeTypeOf(
        'number',
      )
      expect(pathLength(k.strokes[0]!.samples)).toBeGreaterThan(1)
    }
  })
})
