import { describe, expect, it } from 'vitest'
import {
  LEARNED_SCORE_THRESHOLD,
  REVIEW_FAIL_THRESHOLD,
  nextStudyStatus,
} from './status'

const none = { guided: false, tracing: false, free: false }
const guidedOnly = { guided: true, tracing: false, free: false }
const guidedTracing = { guided: true, tracing: true, free: false }
const allModes = { guided: true, tracing: true, free: true }

describe('nextStudyStatus — pass criteria for Изучен', () => {
  it('marks learned on successful free-write (≥ threshold)', () => {
    expect(
      nextStudyStatus({
        currentStatus: 'not_started',
        mode: 'free',
        score: LEARNED_SCORE_THRESHOLD,
        modesCompleted: { ...none, free: true },
      }),
    ).toBe('learned')

    expect(
      nextStudyStatus({
        currentStatus: 'in_progress',
        mode: 'free',
        score: 95,
        modesCompleted: { ...guidedOnly, free: true },
      }),
    ).toBe('learned')
  })

  it('keeps in_progress when free-write score is below threshold', () => {
    expect(
      nextStudyStatus({
        currentStatus: 'in_progress',
        mode: 'free',
        score: LEARNED_SCORE_THRESHOLD - 1,
        modesCompleted: { ...none, free: true },
      }),
    ).toBe('in_progress')
  })

  it('marks learned when guided+tracing completed and score ≥ threshold', () => {
    expect(
      nextStudyStatus({
        currentStatus: 'in_progress',
        mode: 'tracing',
        score: LEARNED_SCORE_THRESHOLD,
        modesCompleted: guidedTracing,
      }),
    ).toBe('learned')
  })

  it('does not require free mode if guided+tracing already passed threshold', () => {
    expect(
      nextStudyStatus({
        currentStatus: 'in_progress',
        mode: 'guided',
        score: 88,
        modesCompleted: guidedTracing,
      }),
    ).toBe('learned')
  })

  it('guided alone even with high score stays in_progress', () => {
    expect(
      nextStudyStatus({
        currentStatus: 'not_started',
        mode: 'guided',
        score: 100,
        modesCompleted: guidedOnly,
      }),
    ).toBe('in_progress')
  })

  it('does not require all three modes (regression of old rule)', () => {
    expect(
      nextStudyStatus({
        currentStatus: 'in_progress',
        mode: 'free',
        score: 82,
        modesCompleted: { guided: false, tracing: false, free: true },
      }),
    ).toBe('learned')
  })
})

describe('nextStudyStatus — already studied / spaced-rep', () => {
  it('keeps learned when practicing again with decent score', () => {
    expect(
      nextStudyStatus({
        currentStatus: 'learned',
        mode: 'free',
        score: REVIEW_FAIL_THRESHOLD,
        modesCompleted: allModes,
      }),
    ).toBe('learned')

    expect(
      nextStudyStatus({
        currentStatus: 'learned',
        mode: 'guided',
        score: 70,
        modesCompleted: allModes,
      }),
    ).toBe('learned')
  })

  it('sets needs_review only when score falls below fail threshold', () => {
    expect(
      nextStudyStatus({
        currentStatus: 'learned',
        mode: 'free',
        score: REVIEW_FAIL_THRESHOLD - 1,
        modesCompleted: allModes,
      }),
    ).toBe('needs_review')
  })

  it('never regresses learned → in_progress', () => {
    expect(
      nextStudyStatus({
        currentStatus: 'learned',
        mode: 'tracing',
        score: 65,
        modesCompleted: allModes,
      }),
    ).not.toBe('in_progress')
  })

  it('restores learned from needs_review on passing score', () => {
    expect(
      nextStudyStatus({
        currentStatus: 'needs_review',
        mode: 'free',
        score: LEARNED_SCORE_THRESHOLD,
        modesCompleted: allModes,
      }),
    ).toBe('learned')
  })

  it('keeps needs_review on weak score (no silent drop to in_progress)', () => {
    expect(
      nextStudyStatus({
        currentStatus: 'needs_review',
        mode: 'guided',
        score: 50,
        modesCompleted: allModes,
      }),
    ).toBe('needs_review')
  })

  it('recall can demote learned → needs_review on weak score', () => {
    expect(
      nextStudyStatus({
        currentStatus: 'learned',
        mode: 'recall',
        score: REVIEW_FAIL_THRESHOLD - 1,
        modesCompleted: allModes,
      }),
    ).toBe('needs_review')
  })

  it('recall does not unlock Изучен from not_started even with high score', () => {
    expect(
      nextStudyStatus({
        currentStatus: 'not_started',
        mode: 'recall',
        score: 100,
        modesCompleted: guidedTracing,
      }),
    ).toBe('in_progress')
  })
})
