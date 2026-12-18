/** Unified kanji coordinate space matches KanjiVG viewBox. */
export const KANJI_VIEWBOX = 109 as const

export type JlptLevel = 'N5' | 'N4'

export type StrokeTypeCode =
  | 'horizontal'
  | 'vertical'
  | 'leftDiagonal'
  | 'rightDiagonal'
  | 'dot'
  | 'rising'
  | 'bend'
  | 'hook'
  | 'complex'
  | 'unknown'

export interface Point {
  x: number
  y: number
}

export interface StrokeData {
  index: number
  path: string
  startPoint: Point
  endPoint: Point
  /** Sampled polyline in viewBox coordinates, start → end. */
  samples: Point[]
  length: number
  directionAngle: number
  type: StrokeTypeCode
  kvgType?: string
}

export interface WordExample {
  word: string
  reading: string
  meaningRu: string
  meaningEn?: string
  /** Present when the example came from a named dictionary row (not invented). */
  source?: string
  verified?: boolean
}

export interface KanjiEntry {
  id: string
  character: string
  jlptLevel: JlptLevel
  meaningsRu: string[]
  meaningsEn: string[]
  onReadings: string[]
  kunReadings: string[]
  strokeCount: number
  radical?: string
  radicalMeaningRu?: string
  frequency?: number
  examples: WordExample[]
  strokes: StrokeData[]
  source: {
    strokes: string
    metadata: string
    examples?: string
  }
  validationStatus: 'verified' | 'strokes-only' | 'unverified'
  studyOrder: number
}

export type StudyStatus = 'not_started' | 'in_progress' | 'learned' | 'needs_review'

export interface StrokeMistakeSummary {
  strokeIndex: number
  codes: string[]
}

export interface KanjiProgress {
  kanjiId: string
  status: StudyStatus
  attempts: number
  lastScore: number | null
  averageScore: number | null
  bestScore: number | null
  lastStudied: string | null
  mistakes: StrokeMistakeSummary[]
  modesCompleted: {
    guided: boolean
    tracing: boolean
    free: boolean
  }
}

export type PracticeMode = 'guided' | 'tracing' | 'free' | 'recall'

export interface UserStroke {
  points: Point[]
}

export interface StrokeScoreBreakdown {
  startPoint: number
  endPoint: number
  direction: number
  length: number
  geometry: number
  proportions: number
}

export interface StrokeValidationResult {
  strokeIndex: number
  passed: boolean
  score: number
  breakdown: StrokeScoreBreakdown
  issues: string[]
}

export interface ValidationResult {
  overallScore: number
  strokeResults: StrokeValidationResult[]
  orderScore: number
  orderIssues: string[]
  correctStrokeCount: number
  errorCount: number
  recommendations: string[]
  averages: StrokeScoreBreakdown & { order: number }
}
