import type { PracticeMode, StudyStatus } from '@/features/kanji/types'

/** Score needed to mark a kanji as studied (Изучен). */
export const LEARNED_SCORE_THRESHOLD = 80

/**
 * Score below which an already-studied kanji drops to «Требует повторения».
 * Scores at/above this keep «Изучен» when practicing again.
 */
export const REVIEW_FAIL_THRESHOLD = 60

export interface StatusTransitionInput {
  currentStatus: StudyStatus
  mode: PracticeMode
  score: number
  modesCompleted: {
    guided: boolean
    tracing: boolean
    free: boolean
  }
  /** Override default learned threshold (tests / tuning). */
  learnedThreshold?: number
  reviewFailThreshold?: number
}

/**
 * Pass criteria for «Изучен»:
 * 1. Successful free-write: free mode with score ≥ threshold (default 80).
 * 2. Required modes path: guided + tracing both completed and this attempt
 *    score ≥ threshold (free may still be pending).
 * 3. Recovery: status was «Требует повторения» and score ≥ threshold.
 *
 * Already studied:
 * - score < review-fail threshold → «Требует повторения»
 * - otherwise stay «Изучен» (never regress to «В процессе»).
 *
 * «Требует повторения» with a non-passing score stays that way (no silent
 * downgrade to «В процессе»).
 *
 * Otherwise → «В процессе».
 */
export function nextStudyStatus(input: StatusTransitionInput): StudyStatus {
  const learnedAt = input.learnedThreshold ?? LEARNED_SCORE_THRESHOLD
  const failAt = input.reviewFailThreshold ?? REVIEW_FAIL_THRESHOLD
  const { currentStatus, mode, score, modesCompleted } = input
  const passed = score >= learnedAt

  // Recall is practice-from-meaning for already-learned kanji; it never
  // unlocks «Изучен» by itself (pool is already learned / needs_review).
  const freeSuccess = mode === 'free' && passed
  const requiredModesPath =
    modesCompleted.guided && modesCompleted.tracing && passed && mode !== 'recall'

  if (currentStatus === 'learned') {
    if (score < failAt) return 'needs_review'
    return 'learned'
  }

  if (currentStatus === 'needs_review') {
    if (passed) return 'learned'
    return 'needs_review'
  }

  if (freeSuccess || requiredModesPath) {
    return 'learned'
  }

  return 'in_progress'
}

export const STATUS_LABEL_RU: Record<StudyStatus, string> = {
  not_started: 'Не изучен',
  in_progress: 'В процессе',
  learned: 'Изучен',
  needs_review: 'Требует повторения',
}
