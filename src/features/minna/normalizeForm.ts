/** Fullwidth / ASCII digits → Japanese kanji numerals inside textbook forms. */

const FW = '０１２３４５６７８９'
const ASC = '0123456789'

function digitValue(ch: string): number | null {
  const fw = FW.indexOf(ch)
  if (fw >= 0) return fw
  const asc = ASC.indexOf(ch)
  if (asc >= 0) return asc
  return null
}

/** Convert a decimal number 0–99 to kanji (dates / counters in Minna). */
export function numberToKanjiNumerals(n: number): string {
  if (!Number.isFinite(n) || n < 0 || n > 99) return String(n)
  if (n === 0) return '〇'
  const ones = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九']
  if (n < 10) return ones[n]
  const tens = Math.floor(n / 10)
  const rem = n % 10
  const tenPart = tens === 1 ? '十' : `${ones[tens]}十`
  return rem === 0 ? tenPart : `${tenPart}${ones[rem]}`
}

/**
 * Normalize Minna middle-column forms so digit spellings become kanji numerals.
 * Examples: ２人 → 二人, 14日 → 十四日, １日 → 一日.
 */
export function normalizeKanjiForm(form: string): string {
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

/** Kanji code points from a (possibly digit-spelled) textbook form, in order. */
export function extractKanjiChars(text: string): string[] {
  const normalized = normalizeKanjiForm(text).normalize('NFC')
  return Array.from(normalized).filter((ch) => /[\u4e00-\u9fff]/.test(ch))
}
