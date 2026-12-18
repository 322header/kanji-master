import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const files = [
  'minna_vision_L01-05.json',
  'minna_vision_L06-10.json',
  'minna_vision_L11-15.json',
  'minna_vision_L16-20.json',
  'minna_vision_L21-25.json',
].map((name) => join(root, 'scripts', name))

const FW = '０１２３４５６７８９'
const ASC = '0123456789'
const ONES = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九']

function digitValue(ch) {
  const fw = FW.indexOf(ch)
  if (fw >= 0) return fw
  const asc = ASC.indexOf(ch)
  if (asc >= 0) return asc
  return null
}

function numberToKanjiNumerals(n) {
  if (!Number.isFinite(n) || n < 0 || n > 99) return String(n)
  if (n === 0) return '〇'
  if (n < 10) return ONES[n]
  const tens = Math.floor(n / 10)
  const rem = n % 10
  const tenPart = tens === 1 ? '十' : `${ONES[tens]}十`
  return rem === 0 ? tenPart : `${tenPart}${ONES[rem]}`
}

function normalizeKanjiForm(form) {
  if (!form) return ''
  return form.replace(/[0-9０-９]+/g, (digits) => {
    let value = 0
    for (const d of digits) {
      const v = digitValue(d)
      if (v == null) return digits
      value = value * 10 + v
    }
    if (value > 99) return digits
    return numberToKanjiNumerals(value)
  })
}

function normalizeSpaces(s) {
  return String(s || '')
    .replace(/\s+/g, ' ')
    .trim()
}

function extractKanjiChars(text) {
  return Array.from(normalizeKanjiForm(text).normalize('NFC')).filter((ch) =>
    /[\u4e00-\u9fff]/.test(ch),
  )
}

const lessons = []
for (const file of files) {
  const data = JSON.parse(readFileSync(file, 'utf8'))
  for (const L of data.lessons) {
    const words = L.words.map((w, i) => {
      const reading = normalizeSpaces(w.reading)
      const kanjiForm = normalizeKanjiForm(normalizeSpaces(w.kanjiForm))
      const meaningRu = normalizeSpaces(w.meaningRu)
      const kanjiChars = extractKanjiChars(kanjiForm)
      return {
        id: `L${String(L.lesson).padStart(2, '0')}-${String(i + 1).padStart(3, '0')}`,
        lesson: L.lesson,
        reading,
        kanjiForm,
        meaningRu,
        kanjiChars,
        writable: kanjiChars.length > 0,
      }
    })
    lessons.push({
      lesson: L.lesson,
      titleRu: `Урок ${L.lesson}`,
      wordCount: words.length,
      writableCount: words.filter((x) => x.writable).length,
      words,
    })
  }
}

lessons.sort((a, b) => a.lesson - b.lesson)

const payload = {
  source: {
    title: 'みんなの日本語 初級I 第2版 翻訳・文法解説 ロシア語版（新版）',
    file: String.raw`C:\Users\322he\Downloads\Минна (РУССКИЙ).pdf`,
    note: "Personal-use extract of «Новые слова» from the owner's scanned PDF for local study only. Not for redistribution.",
    section: 'I. Новые слова',
    columns: ['reading (kana)', 'kanjiForm', 'meaningRu'],
    lessons: 25,
  },
  lessons,
}

const out = join(root, 'public', 'data', 'minna-words.json')
writeFileSync(out, JSON.stringify(payload, null, 2), 'utf8')

const total = lessons.reduce((n, L) => n + L.wordCount, 0)
const writable = lessons.reduce((n, L) => n + L.writableCount, 0)
console.log(`Wrote ${out}`)
console.log(`lessons=${lessons.length} words=${total} writable=${writable}`)
for (const L of lessons) {
  console.log(
    `  L${String(L.lesson).padStart(2, '0')}: ${String(L.wordCount).padStart(3)} words, ${String(L.writableCount).padStart(3)} writable`,
  )
}
