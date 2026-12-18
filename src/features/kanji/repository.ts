import type { JlptLevel, KanjiEntry } from './types'

interface KanjiDbFile {
  version: number
  viewBox: number
  mode: string
  counts: { total: number; N5: number; N4: number; skipped: number }
  kanji: KanjiEntry[]
}

let cache: KanjiDbFile | null = null
let loading: Promise<KanjiDbFile> | null = null

export async function loadKanjiDb(): Promise<KanjiDbFile> {
  if (cache) return cache
  if (!loading) {
    // Cache-bust so refreshed public/data/kanji-db.json is picked up after deploys.
    loading = fetch(`/data/kanji-db.json?v=${Date.now()}`)
      .then((r) => {
        if (!r.ok) throw new Error('Не удалось загрузить базу кандзи')
        return r.json()
      })
      .then((data: KanjiDbFile) => {
        cache = data
        return data
      })
  }
  return loading
}

export async function getAllKanji(): Promise<KanjiEntry[]> {
  const db = await loadKanjiDb()
  return db.kanji
}

export async function getKanjiByLevel(level: JlptLevel): Promise<KanjiEntry[]> {
  const all = await getAllKanji()
  return all
    .filter((k) => k.jlptLevel === level)
    .sort((a, b) => a.studyOrder - b.studyOrder)
}

export async function getKanjiById(id: string): Promise<KanjiEntry | undefined> {
  const all = await getAllKanji()
  return all.find((k) => k.id === id || k.character === id)
}

export async function getNeighborIds(
  id: string,
  level?: JlptLevel,
): Promise<{ prev: string | null; next: string | null }> {
  const list = level ? await getKanjiByLevel(level) : await getAllKanji()
  const idx = list.findIndex((k) => k.id === id)
  if (idx < 0) return { prev: null, next: null }
  return {
    prev: list[idx - 1]?.id ?? null,
    next: list[idx + 1]?.id ?? null,
  }
}

export function searchKanji(list: KanjiEntry[], query: string): KanjiEntry[] {
  const q = query.trim().toLowerCase()
  if (!q) return list
  return list.filter((k) => {
    if (k.character.includes(q)) return true
    if (k.meaningsRu.some((m) => m.toLowerCase().includes(q))) return true
    if (k.meaningsEn.some((m) => m.toLowerCase().includes(q))) return true
    if (k.onReadings.some((m) => m.includes(q))) return true
    if (k.kunReadings.some((m) => m.includes(q))) return true
    if (k.examples.some((e) => e.word.includes(q) || e.reading.includes(q) || e.meaningRu.toLowerCase().includes(q)))
      return true
    return false
  })
}

export async function getDbCounts() {
  const db = await loadKanjiDb()
  return db.counts
}
