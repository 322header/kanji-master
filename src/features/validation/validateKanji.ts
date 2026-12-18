import type {
  KanjiEntry,
  StrokeData,
  StrokeScoreBreakdown,
  UserStroke,
  ValidationResult,
} from '@/features/kanji/types'
import { validateStroke } from './scoreStroke'

const emptyBreakdown = (): StrokeScoreBreakdown => ({
  startPoint: 0,
  endPoint: 0,
  direction: 0,
  length: 0,
  geometry: 0,
  proportions: 0,
})

function averageBreakdown(
  results: { breakdown: StrokeScoreBreakdown }[],
): StrokeScoreBreakdown {
  if (results.length === 0) return emptyBreakdown()
  const sum = emptyBreakdown()
  for (const r of results) {
    sum.startPoint += r.breakdown.startPoint
    sum.endPoint += r.breakdown.endPoint
    sum.direction += r.breakdown.direction
    sum.length += r.breakdown.length
    sum.geometry += r.breakdown.geometry
    sum.proportions += r.breakdown.proportions
  }
  const n = results.length
  return {
    startPoint: Math.round(sum.startPoint / n),
    endPoint: Math.round(sum.endPoint / n),
    direction: Math.round(sum.direction / n),
    length: Math.round(sum.length / n),
    geometry: Math.round(sum.geometry / n),
    proportions: Math.round(sum.proportions / n),
  }
}

/**
 * Validate a full kanji attempt.
 * Assumes user strokes are in the order written. Order errors (too many / too few /
 * merged strokes) are scored explicitly and heavily weight the overall grade.
 */
export function validateKanji(
  kanji: KanjiEntry,
  userStrokes: UserStroke[],
): ValidationResult {
  const refs = kanji.strokes
  const orderIssues: string[] = []
  const recommendations: string[] = []

  if (userStrokes.length === 0) {
    return {
      overallScore: 0,
      strokeResults: [],
      orderScore: 0,
      orderIssues: ['нет_черт'],
      correctStrokeCount: 0,
      errorCount: refs.length,
      recommendations: ['Напишите иероглиф по чертам в правильном порядке.'],
      averages: { ...emptyBreakdown(), order: 0 },
    }
  }

  if (userStrokes.length < refs.length) {
    orderIssues.push('пропущены_черты')
    recommendations.push(
      `Не хватает черт: ожидалось ${refs.length}, написано ${userStrokes.length}.`,
    )
  }
  if (userStrokes.length > refs.length) {
    orderIssues.push('лишние_черты')
    recommendations.push(
      `Слишком много черт: ожидалось ${refs.length}, написано ${userStrokes.length}.`,
    )
  }
  if (userStrokes.length === 1 && refs.length > 2) {
    orderIssues.push('слияние_черт')
    recommendations.push('Нельзя писать весь иероглиф одним движением.')
  }

  const pairCount = Math.min(userStrokes.length, refs.length)
  const strokeResults = []
  for (let i = 0; i < pairCount; i++) {
    const result = validateStroke(refs[i]!, userStrokes[i]!)
    strokeResults.push(result)
    if (!result.passed) {
      recommendations.push(
        `Черта ${i + 1}: ${humanizeIssues(result.issues)}.`,
      )
    }
  }

  // Unmatched reference strokes count as errors.
  for (let i = pairCount; i < refs.length; i++) {
    strokeResults.push({
      strokeIndex: i,
      passed: false,
      score: 0,
      breakdown: emptyBreakdown(),
      issues: ['черта_пропущена'],
    })
  }

  const strokeAvg =
    strokeResults.length === 0
      ? 0
      : strokeResults.reduce((s, r) => s + r.score, 0) / strokeResults.length

  let orderScore = 100
  if (userStrokes.length !== refs.length) {
    const delta = Math.abs(userStrokes.length - refs.length)
    orderScore = Math.max(0, 100 - delta * 40)
  }
  if (orderIssues.includes('слияние_черт')) {
    orderScore = Math.min(orderScore, 15)
  }

  // Detect likely order swap: stroke i looks more like ref j.
  if (userStrokes.length === refs.length && refs.length >= 2) {
    const swapHint = detectOrderSwap(refs, userStrokes)
    if (swapHint) {
      orderIssues.push('неверный_порядок')
      orderScore = Math.min(orderScore, 40)
      recommendations.push(swapHint)
    }
  }

  const correctStrokeCount = strokeResults.filter((r) => r.passed).length
  const errorCount =
    strokeResults.filter((r) => !r.passed).length +
    Math.max(0, userStrokes.length - refs.length)

  // Critical order errors must pull the grade down hard.
  const overallScore = Math.round(strokeAvg * 0.72 + orderScore * 0.28)

  const averages = {
    ...averageBreakdown(strokeResults),
    order: orderScore,
  }

  if (overallScore >= 85 && recommendations.length === 0) {
    recommendations.push('Отличная работа — порядок и геометрия верны.')
  } else if (overallScore >= 70) {
    recommendations.push('Хороший результат. Подправьте отмеченные черты.')
  }

  return {
    overallScore,
    strokeResults,
    orderScore,
    orderIssues,
    correctStrokeCount,
    errorCount,
    recommendations,
    averages,
  }
}

function humanizeIssues(codes: string[]): string {
  const map: Record<string, string> = {
    неверная_начальная_точка: 'начните ближе к эталону',
    неверная_конечная_точка: 'закончите ближе к эталону',
    обратное_направление: 'направление черты обратное',
    неверный_угол: 'скорректируйте угол',
    слишком_короткая_черта: 'черта слишком короткая',
    слишком_длинная_черта: 'черта слишком длинная',
    неверная_геометрия: 'форма траектории не совпадает',
    неверные_пропорции: 'проверьте пропорции и положение',
    черта_слишком_короткая: 'слишком мало точек движения',
    черта_пропущена: 'черта пропущена',
  }
  return codes.map((c) => map[c] ?? c).join('; ')
}

function detectOrderSwap(refs: StrokeData[], userStrokes: UserStroke[]): string | null {
  // If stroke 0 matches ref 1 better than ref 0, and stroke 1 matches ref 0 — order swap.
  if (refs.length < 2) return null
  const s0r0 = validateStroke(refs[0]!, userStrokes[0]!).score
  const s0r1 = validateStroke(refs[1]!, userStrokes[0]!).score
  const s1r0 = validateStroke(refs[0]!, userStrokes[1]!).score
  const s1r1 = validateStroke(refs[1]!, userStrokes[1]!).score

  if (s0r1 > s0r0 + 18 && s1r0 > s1r1 + 18) {
    return 'Похоже, первые две черты написаны в обратном порядке.'
  }
  return null
}

export function validateSingleStrokeStep(
  reference: StrokeData,
  user: UserStroke,
): ReturnType<typeof validateStroke> {
  return validateStroke(reference, user)
}
