import type { KanjiProgress, StudyStatus } from '@/features/kanji/types'
import {
  clearAllProgress,
  getAllProgress,
  getMetaValue,
  putProgressBatch,
  setMetaValue,
} from '@/features/progress/db'

export const BACKUP_FORMAT = 'kanji-master-progress' as const
export const BACKUP_VERSION = 1 as const
export const LAST_BACKUP_META_KEY = 'lastBackupAt'

export type ImportMode = 'merge' | 'replace'

export interface ProgressBackupFile {
  format: typeof BACKUP_FORMAT
  version: number
  exportedAt: string
  progress: KanjiProgress[]
}

export interface ImportSummary {
  mode: ImportMode
  imported: number
  written: number
  skipped: number
}

const STATUS_RANK: Record<StudyStatus, number> = {
  not_started: 0,
  in_progress: 1,
  needs_review: 2,
  learned: 3,
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isStudyStatus(value: unknown): value is StudyStatus {
  return (
    value === 'not_started' ||
    value === 'in_progress' ||
    value === 'learned' ||
    value === 'needs_review'
  )
}

function sanitizeProgress(raw: unknown): KanjiProgress | null {
  if (!isRecord(raw) || typeof raw.kanjiId !== 'string' || !raw.kanjiId) {
    return null
  }
  const modes = isRecord(raw.modesCompleted) ? raw.modesCompleted : {}
  const mistakes = Array.isArray(raw.mistakes)
    ? raw.mistakes
        .filter(isRecord)
        .map((m) => ({
          strokeIndex: typeof m.strokeIndex === 'number' ? m.strokeIndex : 0,
          codes: Array.isArray(m.codes)
            ? m.codes.filter((c): c is string => typeof c === 'string')
            : [],
        }))
    : []

  return {
    kanjiId: raw.kanjiId,
    status: isStudyStatus(raw.status) ? raw.status : 'not_started',
    attempts: typeof raw.attempts === 'number' ? Math.max(0, raw.attempts) : 0,
    lastScore: typeof raw.lastScore === 'number' ? raw.lastScore : null,
    averageScore: typeof raw.averageScore === 'number' ? raw.averageScore : null,
    bestScore: typeof raw.bestScore === 'number' ? raw.bestScore : null,
    lastStudied: typeof raw.lastStudied === 'string' ? raw.lastStudied : null,
    mistakes,
    modesCompleted: {
      guided: Boolean(modes.guided),
      tracing: Boolean(modes.tracing),
      free: Boolean(modes.free),
    },
  }
}

export function parseProgressBackup(raw: unknown): ProgressBackupFile {
  if (!isRecord(raw)) {
    throw new Error('Файл должен содержать JSON-объект.')
  }
  if (raw.format !== BACKUP_FORMAT) {
    throw new Error('Это не файл прогресса KANJI MASTER.')
  }
  if (typeof raw.version !== 'number' || raw.version < 1) {
    throw new Error('Неподдерживаемая версия файла резервной копии.')
  }
  if (!Array.isArray(raw.progress)) {
    throw new Error('В файле нет массива progress.')
  }

  const progress = raw.progress
    .map(sanitizeProgress)
    .filter((item): item is KanjiProgress => item != null)

  if (progress.length === 0 && raw.progress.length > 0) {
    throw new Error('Не удалось прочитать записи прогресса из файла.')
  }

  return {
    format: BACKUP_FORMAT,
    version: raw.version,
    exportedAt:
      typeof raw.exportedAt === 'string'
        ? raw.exportedAt
        : new Date().toISOString(),
    progress,
  }
}

/** Prefer newer / richer record when merging two progress rows. */
export function mergeProgressRecord(
  current: KanjiProgress | undefined,
  incoming: KanjiProgress,
): KanjiProgress {
  if (!current) return incoming

  const currentTime = current.lastStudied ? Date.parse(current.lastStudied) : 0
  const incomingTime = incoming.lastStudied ? Date.parse(incoming.lastStudied) : 0
  const preferIncoming =
    incomingTime > currentTime ||
    (incomingTime === currentTime && incoming.attempts > current.attempts)

  const newer = preferIncoming ? incoming : current
  const older = preferIncoming ? current : incoming

  const bestCandidates = [current.bestScore, incoming.bestScore].filter(
    (n): n is number => typeof n === 'number',
  )

  let status = newer.status
  if (STATUS_RANK[older.status] > STATUS_RANK[status]) {
    // Keep a stronger status only if the older row is not stale by many attempts
    // and the newer one is still early.
    if (!(newer.attempts >= older.attempts && STATUS_RANK[newer.status] >= 1)) {
      status = older.status
    }
  }
  if (
    (current.status === 'needs_review' || incoming.status === 'needs_review') &&
    status === 'learned' &&
    newer.status === 'needs_review'
  ) {
    status = 'needs_review'
  }

  return {
    kanjiId: incoming.kanjiId,
    status,
    attempts: Math.max(current.attempts, incoming.attempts),
    lastScore: newer.lastScore,
    averageScore: newer.averageScore,
    bestScore: bestCandidates.length ? Math.max(...bestCandidates) : null,
    lastStudied: newer.lastStudied ?? older.lastStudied,
    mistakes: newer.mistakes.length ? newer.mistakes : older.mistakes,
    modesCompleted: {
      guided: current.modesCompleted.guided || incoming.modesCompleted.guided,
      tracing: current.modesCompleted.tracing || incoming.modesCompleted.tracing,
      free: current.modesCompleted.free || incoming.modesCompleted.free,
    },
  }
}

export async function buildProgressBackup(): Promise<ProgressBackupFile> {
  const progress = await getAllProgress()
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    progress,
  }
}

export function backupFilename(exportedAt = new Date()): string {
  const stamp = exportedAt.toISOString().slice(0, 19).replace(/[:T]/g, '-')
  return `kanji-master-progress-${stamp}.json`
}

export function downloadProgressBackup(backup: ProgressBackupFile): void {
  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = backupFilename(new Date(backup.exportedAt))
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export async function exportProgressToFile(): Promise<ProgressBackupFile> {
  const backup = await buildProgressBackup()
  downloadProgressBackup(backup)
  return backup
}

/** Download a JSON copy and record last backup time in IndexedDB meta. */
export async function backupProgressNow(): Promise<ProgressBackupFile> {
  const backup = await exportProgressToFile()
  await setMetaValue(LAST_BACKUP_META_KEY, backup.exportedAt)
  return backup
}

export async function getLastBackupAt(): Promise<string | null> {
  const value = await getMetaValue(LAST_BACKUP_META_KEY)
  return typeof value === 'string' ? value : null
}

export async function readBackupFile(file: File): Promise<ProgressBackupFile> {
  const text = await file.text()
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('Файл повреждён или это не JSON.')
  }
  return parseProgressBackup(parsed)
}

export async function importProgressFromBackup(
  backup: ProgressBackupFile,
  mode: ImportMode,
): Promise<ImportSummary> {
  const incoming = backup.progress
  if (mode === 'replace') {
    await clearAllProgress()
    await putProgressBatch(incoming)
    return {
      mode,
      imported: incoming.length,
      written: incoming.length,
      skipped: 0,
    }
  }

  const existing = await getAllProgress()
  const map = new Map(existing.map((row) => [row.kanjiId, row]))
  const next: KanjiProgress[] = []
  let skipped = 0

  for (const row of incoming) {
    const merged = mergeProgressRecord(map.get(row.kanjiId), row)
    const before = map.get(row.kanjiId)
    if (before && JSON.stringify(before) === JSON.stringify(merged)) {
      skipped += 1
      continue
    }
    map.set(row.kanjiId, merged)
    next.push(merged)
  }

  await putProgressBatch(next)
  return {
    mode,
    imported: incoming.length,
    written: next.length,
    skipped,
  }
}
