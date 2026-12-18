export interface MinnaWord {
  id: string
  lesson: number
  reading: string
  /** Middle-column written form from the textbook (kanji ± kana). */
  kanjiForm: string
  meaningRu: string
  kanjiChars: string[]
  /** True when the middle column contains at least one kanji. */
  writable: boolean
}

export interface MinnaLesson {
  lesson: number
  titleRu: string
  wordCount: number
  writableCount: number
  words: MinnaWord[]
}

export interface MinnaWordsFile {
  source: {
    title: string
    file: string
    note: string
    section: string
    columns: string[]
    lessons: number
  }
  lessons: MinnaLesson[]
}
