/** CJK Unified Ideographs — enough for JLPT N5/N4 example words. */
const KANJI_RE = /[\u4e00-\u9fff]/
const HIRAGANA_RE = /[\u3041-\u3096]/
const KATAKANA_RE = /[\u30a1-\u30fa]/

export function isKanjiChar(ch: string): boolean {
  return ch.length > 0 && KANJI_RE.test(ch)
}

export function isHiraganaChar(ch: string): boolean {
  return ch.length > 0 && HIRAGANA_RE.test(ch)
}

export function isKatakanaChar(ch: string): boolean {
  return ch.length > 0 && KATAKANA_RE.test(ch)
}

export function isKanaChar(ch: string): boolean {
  return isHiraganaChar(ch) || isKatakanaChar(ch)
}
