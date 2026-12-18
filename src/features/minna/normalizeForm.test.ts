import { describe, expect, it } from 'vitest'
import {
  extractKanjiChars,
  normalizeKanjiForm,
  numberToKanjiNumerals,
} from './normalizeForm'

describe('normalizeKanjiForm', () => {
  it('turns digit+人 into two kanji', () => {
    expect(normalizeKanjiForm('２人')).toBe('二人')
    expect(normalizeKanjiForm('１人')).toBe('一人')
    expect(extractKanjiChars('２人')).toEqual(['二', '人'])
    expect(extractKanjiChars('１人')).toEqual(['一', '人'])
  })

  it('turns date digits into kanji numerals', () => {
    expect(normalizeKanjiForm('１日')).toBe('一日')
    expect(normalizeKanjiForm('14日')).toBe('十四日')
    expect(normalizeKanjiForm('20日')).toBe('二十日')
    expect(extractKanjiChars('14日')).toEqual(['十', '四', '日'])
  })

  it('keeps real multi-kanji forms intact', () => {
    expect(normalizeKanjiForm('先生')).toBe('先生')
    expect(extractKanjiChars('先生')).toEqual(['先', '生'])
    expect(extractKanjiChars('会社員')).toEqual(['会', '社', '員'])
    expect(extractKanjiChars('大学')).toEqual(['大', '学'])
  })

  it('maps small numbers', () => {
    expect(numberToKanjiNumerals(2)).toBe('二')
    expect(numberToKanjiNumerals(10)).toBe('十')
    expect(numberToKanjiNumerals(24)).toBe('二十四')
  })
})
