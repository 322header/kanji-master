import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { KanjiProgress, PracticeMode, StudyStatus } from '@/features/kanji/types'
import { LEARNED_SCORE_THRESHOLD, nextStudyStatus } from './status'

const LEARNING_MODES = new Set<PracticeMode>(['guided', 'tracing', 'free'])

interface KanjiMasterDB extends DBSchema {
  progress: {
    key: string
    value: KanjiProgress
    indexes: { 'by-status': StudyStatus }
  }
  meta: {
    key: string
    value: { key: string; value: unknown }
  }
}

const DB_NAME = 'kanji-master'
const DB_VERSION = 1

let dbPromise: Promise<IDBPDatabase<KanjiMasterDB>> | null = null

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<KanjiMasterDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const store = db.createObjectStore('progress', { keyPath: 'kanjiId' })
        store.createIndex('by-status', 'status')
        db.createObjectStore('meta', { keyPath: 'key' })
      },
    })
  }
  return dbPromise
}

export function emptyProgress(kanjiId: string): KanjiProgress {
  return {
    kanjiId,
    status: 'not_started',
    attempts: 0,
    lastScore: null,
    averageScore: null,
    bestScore: null,
    lastStudied: null,
    mistakes: [],
    modesCompleted: { guided: false, tracing: false, free: false },
  }
}

export async function getProgress(kanjiId: string): Promise<KanjiProgress> {
  const db = await getDb()
  return (await db.get('progress', kanjiId)) ?? emptyProgress(kanjiId)
}

export async function getAllProgress(): Promise<KanjiProgress[]> {
  const db = await getDb()
  return db.getAll('progress')
}

export async function saveProgress(progress: KanjiProgress): Promise<void> {
  const db = await getDb()
  await db.put('progress', progress)
}

export async function recordAttempt(input: {
  kanjiId: string
  score: number
  mode: PracticeMode
  mistakeCodes?: { strokeIndex: number; codes: string[] }[]
  markLearnedThreshold?: number
}): Promise<KanjiProgress> {
  const current = await getProgress(input.kanjiId)
  const attempts = current.attempts + 1
  const averageScore =
    current.averageScore == null
      ? input.score
      : Math.round((current.averageScore * current.attempts + input.score) / attempts)
  const bestScore = Math.max(current.bestScore ?? 0, input.score)
  // Recall does not unlock guided/tracing/free completion flags.
  const modesCompleted = { ...current.modesCompleted }
  if (LEARNING_MODES.has(input.mode)) {
    modesCompleted[input.mode as 'guided' | 'tracing' | 'free'] = true
  }

  const status = nextStudyStatus({
    currentStatus: current.status,
    mode: input.mode,
    score: input.score,
    modesCompleted,
    learnedThreshold: input.markLearnedThreshold ?? LEARNED_SCORE_THRESHOLD,
  })

  const next: KanjiProgress = {
    kanjiId: input.kanjiId,
    status,
    attempts,
    lastScore: input.score,
    averageScore,
    bestScore,
    lastStudied: new Date().toISOString(),
    mistakes: input.mistakeCodes?.length ? input.mistakeCodes : current.mistakes,
    modesCompleted,
  }
  await saveProgress(next)
  return next
}

export async function getContinueTarget(
  kanjiIds: string[],
): Promise<string | null> {
  const all = await getAllProgress()
  const map = new Map(all.map((p) => [p.kanjiId, p]))
  // Prefer needs_review, then in_progress, then first not_started
  for (const id of kanjiIds) {
    if (map.get(id)?.status === 'needs_review') return id
  }
  for (const id of kanjiIds) {
    if (map.get(id)?.status === 'in_progress') return id
  }
  for (const id of kanjiIds) {
    if (!map.has(id) || map.get(id)?.status === 'not_started') return id
  }
  return kanjiIds[0] ?? null
}

export async function summarizeProgress(kanjiIds: string[]) {
  const all = await getAllProgress()
  const set = new Set(kanjiIds)
  const relevant = all.filter((p) => set.has(p.kanjiId))
  const learned = relevant.filter((p) => p.status === 'learned').length
  const inProgress = relevant.filter((p) => p.status === 'in_progress').length
  const needsReview = relevant.filter((p) => p.status === 'needs_review').length
  const notStarted = kanjiIds.length - learned - inProgress - needsReview
  return {
    total: kanjiIds.length,
    learned,
    inProgress,
    needsReview,
    notStarted: Math.max(0, notStarted),
  }
}

export async function getMetaValue(key: string): Promise<unknown> {
  const db = await getDb()
  const row = await db.get('meta', key)
  return row?.value
}

export async function setMetaValue(key: string, value: unknown): Promise<void> {
  const db = await getDb()
  await db.put('meta', { key, value })
}

export async function clearAllProgress(): Promise<void> {
  const db = await getDb()
  await db.clear('progress')
}

export async function putProgressBatch(rows: KanjiProgress[]): Promise<void> {
  if (rows.length === 0) return
  const db = await getDb()
  const tx = db.transaction('progress', 'readwrite')
  await Promise.all(rows.map((row) => tx.store.put(row)))
  await tx.done
}
