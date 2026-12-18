import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { KanjiEntry } from '@/features/kanji/types'
import { isHiraganaChar, isKanjiChar, isKatakanaChar } from '@/features/kanji/chars'

function briefList(items: string[], max = 3): string {
  if (items.length === 0) return ''
  const shown = items.slice(0, max)
  const more = items.length > max ? '…' : ''
  return `${shown.join(', ')}${more}`
}

type TipKind = 'kanji' | 'hiragana' | 'katakana'

function tipKindFor(ch: string): TipKind | null {
  if (isKanjiChar(ch)) return 'kanji'
  if (isHiraganaChar(ch)) return 'hiragana'
  if (isKatakanaChar(ch)) return 'katakana'
  return null
}

interface ExampleKanjiTipProps {
  word: string
  /** Character of the detail page — kept visually accented. */
  highlightChar: string
  byChar: Map<string, KanjiEntry>
}

export function ExampleKanjiTip({ word, highlightChar, byChar }: ExampleKanjiTipProps) {
  const tipId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const [openIdx, setOpenIdx] = useState<number | null>(null)
  const chars = [...word]
  const openChar = openIdx != null ? chars[openIdx] : null
  const openKind = openChar ? tipKindFor(openChar) : null
  const openEntry =
    openKind === 'kanji' && openChar ? byChar.get(openChar) ?? null : null

  useEffect(() => {
    if (openIdx == null) return
    const onPointer = (e: PointerEvent) => {
      const root = rootRef.current
      if (root && !root.contains(e.target as Node)) setOpenIdx(null)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenIdx(null)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [openIdx])

  return (
    <div className="example-kanji-wrap" ref={rootRef}>
      <div className="word">
        {chars.map((ch, i) => {
          const kind = tipKindFor(ch)
          if (!kind) {
            return (
              <span key={`${ch}-${i}`} className="example-other">
                {ch}
              </span>
            )
          }
          const isOpen = openIdx === i
          if (kind === 'kanji') {
            const isCurrent = ch === highlightChar
            return (
              <button
                key={`${ch}-${i}`}
                type="button"
                className={[
                  'example-kanji',
                  isCurrent ? 'is-current' : '',
                  isOpen ? 'is-open' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-expanded={isOpen}
                aria-controls={isOpen ? tipId : undefined}
                onClick={() => setOpenIdx((prev) => (prev === i ? null : i))}
              >
                {ch}
              </button>
            )
          }
          return (
            <button
              key={`${ch}-${i}`}
              type="button"
              className={['example-kana', isOpen ? 'is-open' : ''].filter(Boolean).join(' ')}
              aria-expanded={isOpen}
              aria-controls={isOpen ? tipId : undefined}
              onClick={() => setOpenIdx((prev) => (prev === i ? null : i))}
            >
              {ch}
            </button>
          )
        })}
      </div>

      {openIdx != null && openChar && openKind ? (
        <div
          id={tipId}
          className="example-kanji-tip"
          role="dialog"
          aria-label={`Подсказка: ${openChar}`}
        >
          <div className="example-kanji-tip-head">
            <span className="example-kanji-tip-glyph" lang="ja">
              {openChar}
            </span>
            <button
              type="button"
              className="example-kanji-tip-close"
              aria-label="Закрыть"
              onClick={() => setOpenIdx(null)}
            >
              ×
            </button>
          </div>

          {openKind === 'hiragana' ? (
            <p className="example-kanji-tip-kana">
              Хирагана: слог чтения, не иероглиф
            </p>
          ) : openKind === 'katakana' ? (
            <p className="example-kanji-tip-kana">
              Катакана: слог чтения, не иероглиф
            </p>
          ) : openEntry ? (
            <>
              <p className="example-kanji-tip-ru">
                {openEntry.meaningsRu.length
                  ? openEntry.meaningsRu.join(', ')
                  : 'значение не указано'}
              </p>
              <p className="example-kanji-tip-meta">
                {openEntry.jlptLevel}
                {briefList(openEntry.onReadings) ? (
                  <>
                    {' '}
                    · он: <span lang="ja">{briefList(openEntry.onReadings)}</span>
                  </>
                ) : null}
                {briefList(openEntry.kunReadings) ? (
                  <>
                    {' '}
                    · кун: <span lang="ja">{briefList(openEntry.kunReadings)}</span>
                  </>
                ) : null}
              </p>
              <Link
                to={`/kanji/${openEntry.id}`}
                className="example-kanji-tip-link"
                onClick={() => setOpenIdx(null)}
              >
                Открыть карточку →
              </Link>
            </>
          ) : (
            <p className="example-kanji-tip-missing">нет в N5/N4</p>
          )}
        </div>
      ) : null}
    </div>
  )
}
