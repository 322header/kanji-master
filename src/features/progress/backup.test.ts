import { describe, expect, it } from 'vitest'
import type { KanjiProgress } from '@/features/kanji/types'
import {
  BACKUP_FORMAT,
  mergeProgressRecord,
  parseProgressBackup,
} from './backup'

function row(partial: Partial<KanjiProgress> & { kanjiId: string }): KanjiProgress {
  return {
    status: 'not_started',
    attempts: 0,
    lastScore: null,
    averageScore: null,
    bestScore: null,
    lastStudied: null,
    mistakes: [],
    modesCompleted: { guided: false, tracing: false, free: false },
    ...partial,
  }
}

describe('parseProgressBackup', () => {
  it('accepts a valid backup object', () => {
    const parsed = parseProgressBackup({
      format: BACKUP_FORMAT,
      version: 1,
      exportedAt: '2026-12-05T12:00:00.000Z',
      progress: [
        row({
          kanjiId: 'n5-日',
          status: 'learned',
          attempts: 3,
          bestScore: 90,
        }),
      ],
    })
    expect(parsed.progress).toHaveLength(1)
    expect(parsed.progress[0]?.kanjiId).toBe('n5-日')
  })

  it('rejects unknown format', () => {
    expect(() =>
      parseProgressBackup({ format: 'other', version: 1, progress: [] }),
    ).toThrow(/KANJI MASTER/)
  })
})

describe('mergeProgressRecord', () => {
  it('ORs completed modes and keeps the higher best score', () => {
    const current = row({
      kanjiId: 'n5-木',
      status: 'in_progress',
      attempts: 2,
      bestScore: 70,
      lastStudied: '2026-12-01T10:00:00.000Z',
      modesCompleted: { guided: true, tracing: false, free: false },
    })
    const incoming = row({
      kanjiId: 'n5-木',
      status: 'learned',
      attempts: 5,
      bestScore: 88,
      lastStudied: '2026-12-04T10:00:00.000Z',
      modesCompleted: { guided: false, tracing: true, free: true },
    })
    const merged = mergeProgressRecord(current, incoming)
    expect(merged.attempts).toBe(5)
    expect(merged.bestScore).toBe(88)
    expect(merged.modesCompleted).toEqual({
      guided: true,
      tracing: true,
      free: true,
    })
    expect(merged.status).toBe('learned')
  })
})
