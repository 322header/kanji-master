import { describe, expect, it } from 'vitest'
import { answersMatch, extractKanjiChars, normalizeKanjiAnswer } from './repository'

describe('minna answer matching', () => {
  it('ignores spaces between kana/kanji', () => {
    expect(answersMatch('あの 人', 'あの人')).toBe(true)
    expect(normalizeKanjiAnswer('学 生')).toBe('学生')
  })

  it('allows dropping [な] tags', () => {
    expect(answersMatch('好き', '好き[な]')).toBe(true)
    expect(answersMatch('好き[な]', '好き[な]')).toBe(true)
  })

  it('rejects wrong forms', () => {
    expect(answersMatch('先生', '学生')).toBe(false)
    expect(answersMatch('', '学生')).toBe(false)
  })

  it('extracts kanji characters only', () => {
    expect(extractKanjiChars('あの 人')).toEqual(['人'])
    expect(extractKanjiChars('飲み物')).toEqual(['飲', '物'])
    expect(extractKanjiChars('スポーツ')).toEqual([])
  })
})
