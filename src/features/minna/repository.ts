import type { MinnaLesson, MinnaWord, MinnaWordsFile } from './types'
import { extractKanjiChars, normalizeKanjiForm } from './normalizeForm'

export { extractKanjiChars, normalizeKanjiForm } from './normalizeForm'

let cache: MinnaWordsFile | null = null
let loading: Promise<MinnaWordsFile> | null = null

function enrichWord(w: MinnaWord): MinnaWord {
  const kanjiForm = normalizeKanjiForm(w.kanjiForm)
  const kanjiChars = extractKanjiChars(kanjiForm)
  return {
    ...w,
    kanjiForm,
    kanjiChars,
    writable: kanjiChars.length > 0,
  }
}

export async function loadMinnaWords(): Promise<MinnaWordsFile> {
  if (cache) return cache
  if (!loading) {
    loading = fetch(`/data/minna-words.json?v=${Date.now()}`)
      .then((r) => {
        if (!r.ok) throw new Error('Не удалось загрузить словарь Minna')
        return r.json()
      })
      .then((data: MinnaWordsFile) => {
        cache = {
          ...data,
          lessons: data.lessons.map((L) => {
            const words = L.words.map(enrichWord)
            return {
              ...L,
              words,
              writableCount: words.filter((w) => w.writable).length,
            }
          }),
        }
        return cache
      })
  }
  return loading
}

export async function getMinnaLessons(): Promise<MinnaLesson[]> {
  const db = await loadMinnaWords()
  return db.lessons
}

export async function getWritableMinnaWords(): Promise<MinnaWord[]> {
  const lessons = await getMinnaLessons()
  return lessons.flatMap((L) => L.words.filter((w) => w.writable))
}

/** Strip spaces / fullwidth spaces for answer compare. */
export function normalizeKanjiAnswer(value: string): string {
  return value
    .normalize('NFC')
    .replace(/[\s\u3000]+/g, '')
    .replace(/[［\[]/g, '[')
    .replace(/[］\]]/g, ']')
}

/**
 * Accept the textbook middle column, or the same string without
 * bracketed grammar tags like [な], optional parentheses wrappers.
 */
export function answersMatch(userInput: string, expected: string): boolean {
  const a = normalizeKanjiAnswer(userInput)
  const b = normalizeKanjiAnswer(expected)
  if (!a || !b) return false
  if (a === b) return true
  const stripTags = (s: string) =>
    s
      .replace(/[（(][^）)]*[）)]/g, '')
      .replace(/\[[^\]]*]/g, '')
      .replace(/～/g, '')
  return stripTags(a) === stripTags(b) && stripTags(a).length > 0
}

