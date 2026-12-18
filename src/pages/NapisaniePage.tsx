import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { DrawingCanvas } from '@/features/drawing/DrawingCanvas'
import type { KanjiEntry, UserStroke, ValidationResult } from '@/features/kanji/types'
import { getAllKanji } from '@/features/kanji/repository'
import { getAllProgress, recordAttempt } from '@/features/progress/db'
import { LEARNED_SCORE_THRESHOLD } from '@/features/progress/status'
import { getWritableMinnaWords } from '@/features/minna/repository'
import type { MinnaWord } from '@/features/minna/types'
import { validateKanji } from '@/features/validation'

function shuffle<T>(items: T[]): T[] {
  const next = [...items]
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[next[i], next[j]] = [next[j], next[i]]
  }
  return next
}

type Phase = 'draw' | 'fail' | 'word_ok'
type CellStatus = 'idle' | 'ok' | 'bad'

function emptyStrokeGrid(n: number): UserStroke[][] {
  return Array.from({ length: n }, () => [])
}

function emptyStatusGrid(n: number): CellStatus[] {
  return Array.from({ length: n }, () => 'idle')
}

function emptyHintGrid(n: number): boolean[] {
  return Array.from({ length: n }, () => false)
}

export function NapisaniePage() {
  const [pool, setPool] = useState<MinnaWord[] | null>(null)
  const [kanjiByChar, setKanjiByChar] = useState<Map<string, KanjiEntry>>(new Map())
  const [learnedCount, setLearnedCount] = useState(0)
  const [index, setIndex] = useState(0)
  const [strokesByCell, setStrokesByCell] = useState<UserStroke[][]>([])
  const [cellStatus, setCellStatus] = useState<CellStatus[]>([])
  const [cellScores, setCellScores] = useState<(number | null)[]>([])
  const [activeCell, setActiveCell] = useState(0)
  const [phase, setPhase] = useState<Phase>('draw')
  const [hintByCell, setHintByCell] = useState<boolean[]>([])
  const [busy, setBusy] = useState(false)
  const [doneCount, setDoneCount] = useState(0)
  const [lessonFilter, setLessonFilter] = useState<number | 'all'>('all')
  const [canvasSize, setCanvasSize] = useState(320)

  const [reloadToken, setReloadToken] = useState(0)
  const requestReload = useCallback(() => {
    setReloadToken((n) => n + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [words, allKanji, progress] = await Promise.all([
        getWritableMinnaWords(),
        getAllKanji(),
        getAllProgress(),
      ])
      if (cancelled) return

      const byChar = new Map(allKanji.map((k) => [k.character, k]))
      const learnedIds = new Set(
        progress.filter((p) => p.status === 'learned').map((p) => p.kanjiId),
      )
      setLearnedCount(learnedIds.size)
      setKanjiByChar(byChar)

      const gated = words.filter((w) =>
        w.kanjiChars.every((ch) => {
          const entry = byChar.get(ch)
          return Boolean(entry && learnedIds.has(entry.id))
        }),
      )
      setPool(shuffle(gated))
    })()
    return () => {
      cancelled = true
    }
  }, [reloadToken])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') requestReload()
    }
    window.addEventListener('focus', requestReload)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('focus', requestReload)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [requestReload])

  const lessonsInPool = useMemo(() => {
    if (!pool) return [] as number[]
    return [...new Set(pool.map((w) => w.lesson))].sort((a, b) => a - b)
  }, [pool])

  const filtered = useMemo(() => {
    if (!pool) return null
    if (lessonFilter === 'all') return pool
    return pool.filter((w) => w.lesson === lessonFilter)
  }, [pool, lessonFilter])

  const word =
    filtered && filtered.length > 0 ? filtered[index % filtered.length] : null

  const entries: (KanjiEntry | null)[] = useMemo(() => {
    if (!word) return []
    return word.kanjiChars.map((ch) => kanjiByChar.get(ch) ?? null)
  }, [word, kanjiByChar])

  const charCount = word?.kanjiChars.length ?? 0

  useEffect(() => {
    const updateSize = () => {
      const w = window.innerWidth
      const h = window.innerHeight
      const n = Math.max(1, charCount || 1)
      // Wrap after 3 pads so 4–6 kanji stay readable (2 rows), not tiny one-row cells.
      const cols = Math.min(n, w < 560 ? 2 : 3)
      const gap = 12
      const sidePad = 48
      const byWidth = Math.min(320, Math.max(160, (w - sidePad - gap * (cols - 1)) / cols))
      const rows = Math.ceil(n / cols)
      const byHeight = Math.max(160, Math.min(300, (h - 420) / Math.min(rows, 2)))
      setCanvasSize(Math.floor(Math.min(byWidth, byHeight)))
    }
    updateSize()
    window.addEventListener('resize', updateSize)
    window.addEventListener('orientationchange', updateSize)
    return () => {
      window.removeEventListener('resize', updateSize)
      window.removeEventListener('orientationchange', updateSize)
    }
  }, [charCount])

  const resetWord = useCallback(() => {
    const n = word?.kanjiChars.length ?? 0
    setStrokesByCell(emptyStrokeGrid(n))
    setCellStatus(emptyStatusGrid(n))
    setCellScores(Array.from({ length: n }, () => null))
    setHintByCell(emptyHintGrid(n))
    setActiveCell(0)
    setPhase('draw')
  }, [word])

  // Re-init stroke grids when the word identity changes.
  useEffect(() => {
    if (!word) return
    const n = word.kanjiChars.length
    setStrokesByCell(emptyStrokeGrid(n))
    setCellStatus(emptyStatusGrid(n))
    setCellScores(Array.from({ length: n }, () => null))
    setHintByCell(emptyHintGrid(n))
    setActiveCell(0)
    setPhase('draw')
  }, [word?.id])

  const toggleHint = (cell: number) => {
    setActiveCell(cell)
    setHintByCell((prev) => {
      const next = [...prev]
      next[cell] = !next[cell]
      return next
    })
  }

  const anyHintOn = hintByCell.some(Boolean)
  const toggleAllHints = () => {
    const turnOn = !anyHintOn
    setHintByCell(Array.from({ length: charCount }, () => turnOn))
  }

  const goNextWord = useCallback(() => {
    if (!filtered || filtered.length === 0) return
    setIndex((i) => (i + 1) % filtered.length)
    setDoneCount((n) => n + 1)
  }, [filtered])

  const onStrokeComplete = (cell: number, stroke: UserStroke) => {
    if (busy || phase !== 'draw') return
    const entry = entries[cell]
    if (!entry) return
    setActiveCell(cell)
    setStrokesByCell((prev) => {
      const next = prev.map((row) => [...row])
      const row = next[cell] ?? []
      if (row.length >= entry.strokes.length) return prev
      next[cell] = [...row, stroke]
      return next
    })
    setCellStatus((prev) => {
      const next = [...prev]
      next[cell] = 'idle'
      return next
    })
  }

  const undoActive = () => {
    if (phase !== 'draw') return
    setStrokesByCell((prev) => {
      const next = prev.map((row) => [...row])
      const row = next[activeCell] ?? []
      next[activeCell] = row.slice(0, -1)
      return next
    })
  }

  const clearActive = () => {
    if (phase !== 'draw') return
    setStrokesByCell((prev) => {
      const next = prev.map((row) => [...row])
      next[activeCell] = []
      return next
    })
    setCellStatus((prev) => {
      const next = [...prev]
      next[activeCell] = 'idle'
      return next
    })
  }

  const clearAll = () => {
    if (phase !== 'draw' || !word) return
    setStrokesByCell(emptyStrokeGrid(word.kanjiChars.length))
    setCellStatus(emptyStatusGrid(word.kanjiChars.length))
    setCellScores(Array.from({ length: word.kanjiChars.length }, () => null))
  }

  const anyStrokes = strokesByCell.some((row) => row.length > 0)
  const activeHasStrokes = (strokesByCell[activeCell] ?? []).length > 0

  const checkNow = async () => {
    if (!word || busy || phase !== 'draw') return
    if (entries.some((e) => !e)) return
    setBusy(true)

    const statuses: CellStatus[] = []
    const scores: (number | null)[] = []
    let allOk = true

    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i]!
      const strokes = strokesByCell[i] ?? []
      const result: ValidationResult = validateKanji(entry, strokes)
      const passed = result.overallScore >= LEARNED_SCORE_THRESHOLD && strokes.length > 0
      statuses.push(passed ? 'ok' : 'bad')
      scores.push(result.overallScore)
      if (!passed) allOk = false

      await recordAttempt({
        kanjiId: entry.id,
        score: result.overallScore,
        mode: 'recall',
        mistakeCodes: result.strokeResults
          .filter((s) => s.issues.length)
          .map((s) => ({ strokeIndex: s.strokeIndex, codes: s.issues })),
      })
    }

    setCellStatus(statuses)
    setCellScores(scores)

    if (allOk) {
      setPhase('word_ok')
    } else {
      setPhase('fail')
    }
    setBusy(false)
  }

  const retryAfterFail = () => {
    setPhase('draw')
    setCellStatus((prev) => prev.map((s) => (s === 'ok' ? 'ok' : 'idle')))
  }

  if (pool === null) {
    return <div className="app-shell loading">Загрузка раздела «Написание»…</div>
  }

  if (pool.length === 0) {
    return (
      <div className="app-shell">
        <Link to="/" className="page-back">
          ← На главную
        </Link>
        <div className="napisanie-empty">
          <p className="napisanie-kicker">Minna · Новые слова</p>
          <h1>Написание</h1>
          <p>
            Пока нет слов, где все иероглифы уже со статусом «Изучен» в N5/N4.
            Сначала потренируйте символы в каталоге — тогда здесь откроются слова
            из учебника Minna для рукописной практики.
          </p>
          <p className="napisanie-empty-meta">
            Изученных кандзи сейчас: {learnedCount}
          </p>
          <div
            className="action-row"
            style={{ justifyContent: 'center', marginTop: '1.25rem' }}
          >
            <Link className="btn btn-primary" to="/catalog/N5">
              Изучать N5
            </Link>
            <Link className="btn btn-secondary" to="/catalog/N4">
              Изучать N4
            </Link>
            <Link className="btn btn-ghost" to="/">
              На главную
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (!filtered || !word) {
    return (
      <div className="app-shell">
        <Link to="/" className="page-back">
          ← На главную
        </Link>
        <div className="napisanie-empty">
          <h1>Написание</h1>
          <p>В выбранном уроке нет доступных слов. Выберите другой урок.</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setLessonFilter('all')
              setIndex(0)
            }}
          >
            Все уроки
          </button>
        </div>
      </div>
    )
  }

  if (entries.some((e) => !e) || strokesByCell.length !== word.kanjiChars.length) {
    return (
      <div className="app-shell">
        <Link to="/" className="page-back">
          ← На главную
        </Link>
        <div className="napisanie-empty">
          <h1>Написание</h1>
          <p>Не удалось загрузить траектории для слова. Пропустите или выберите другое.</p>
          <button type="button" className="btn btn-primary" onClick={goNextWord}>
            Следующее слово
          </button>
        </div>
      </div>
    )
  }

  const avgScore =
    cellScores.filter((s): s is number => s != null).length > 0
      ? Math.round(
          cellScores.filter((s): s is number => s != null).reduce((a, b) => a + b, 0) /
            cellScores.filter((s): s is number => s != null).length,
        )
      : null

  return (
    <div className="app-shell napisanie-shell">
      <div className="napisanie-topbar">
        <Link to="/" className="page-back">
          ← На главную
        </Link>
        <span className="napisanie-session-meta">
          Доступно: {pool.length}
          {filtered.length !== pool.length ? ` · в уроке: ${filtered.length}` : ''}
          {doneCount > 0 ? ` · в сессии: ${doneCount}` : ''}
        </span>
      </div>

      <div className="napisanie-layout">
        <p className="napisanie-kicker">Написание · Minna «Новые слова»</p>
        <h1 className="napisanie-title">Напишите иероглифы слова</h1>
        <p className="napisanie-lead">
          Подсказки — чтение и перевод. Все кандзи слова рисуются сразу в соседних
          полях; проверка черт по каждому полю.
        </p>

        <div className="napisanie-filters" aria-label="Фильтр по уроку">
          <label>
            Урок
            <select
              value={lessonFilter === 'all' ? 'all' : String(lessonFilter)}
              onChange={(e) => {
                const v = e.target.value
                setLessonFilter(v === 'all' ? 'all' : Number(v))
                setIndex(0)
              }}
            >
              <option value="all">Все доступные</option>
              {lessonsInPool.map((n) => (
                <option key={n} value={n}>
                  Урок {n}
                </option>
              ))}
            </select>
          </label>
          <Link className="btn btn-ghost" to="/catalog/N5">
            К N5
          </Link>
          <Link className="btn btn-ghost" to="/catalog/N4">
            К N4
          </Link>
        </div>

        <div className="napisanie-prompt" aria-live="polite">
          <div className="napisanie-prompt-card">
            <span className="napisanie-label">Чтение</span>
            <div className="napisanie-reading">{word.reading}</div>
          </div>
          <div className="napisanie-prompt-card">
            <span className="napisanie-label">По-русски</span>
            <div className="napisanie-meaning">{word.meaningRu}</div>
          </div>
        </div>

        <p className="practice-hint napisanie-hint">
          Урок {word.lesson} · {charCount}{' '}
          {charCount === 1 ? 'иероглиф' : charCount < 5 ? 'иероглифа' : 'иероглифов'}
          {phase === 'draw' &&
            (anyHintOn
              ? ' · подсказка включена'
              : ' · нарисуйте все поля, затем «Проверить»')}
          {phase === 'fail' && ' · есть ошибки — исправьте отмеченные поля'}
          {phase === 'word_ok' && ' · слово написано верно'}
        </p>

        <div
          className={`feedback-toast ${
            phase === 'word_ok' ? 'ok' : phase === 'fail' ? 'bad' : ''
          }`}
          role="status"
          aria-live="polite"
        >
          {phase === 'word_ok' && avgScore != null
            ? `Успех · среднее ${avgScore}/100`
            : phase === 'fail'
              ? `Неверно · нужно ≥ ${LEARNED_SCORE_THRESHOLD} в каждом поле`
              : ' '}
        </div>

        {phase === 'word_ok' && (
          <div className="napisanie-reveal" aria-label="Форма из учебника">
            {word.kanjiForm}
          </div>
        )}

        <div
          className="napisanie-canvas-row"
          style={{ ['--napisanie-cells' as string]: String(Math.max(1, charCount)) }}
        >
          {entries.map((entry, cell) => {
            const strokes = strokesByCell[cell] ?? []
            const status = cellStatus[cell] ?? 'idle'
            const score = cellScores[cell]
            const hintOn = Boolean(hintByCell[cell])
            const revealed = hintOn || phase === 'word_ok' || status === 'ok'
            return (
              <div
                key={`${word.id}-cell-${cell}`}
                role="group"
                tabIndex={0}
                className={`napisanie-pad${activeCell === cell ? ' active' : ''}${
                  status === 'ok' ? ' ok' : status === 'bad' ? ' bad' : ''
                }${hintOn ? ' hint-on' : ''}`}
                onPointerDown={() => setActiveCell(cell)}
                onFocus={() => setActiveCell(cell)}
              >
                <div className="napisanie-pad-meta">
                  <span className="napisanie-pad-index">{cell + 1}</span>
                  {phase === 'word_ok' || status === 'ok' ? (
                    <span className="napisanie-pad-glyph revealed">{entry!.character}</span>
                  ) : (
                    <button
                      type="button"
                      className={`napisanie-hint-btn${hintOn ? ' on' : ''}`}
                      aria-pressed={hintOn}
                      aria-label={
                        hintOn
                          ? `Скрыть подсказку для поля ${cell + 1}`
                          : `Показать подсказку для поля ${cell + 1}`
                      }
                      title={hintOn ? 'Скрыть подсказку' : 'Показать подсказку'}
                      onClick={(e) => {
                        e.stopPropagation()
                        toggleHint(cell)
                      }}
                    >
                      ?
                    </button>
                  )}
                  {score != null && (
                    <span className="napisanie-pad-score">{score}</span>
                  )}
                </div>
                <DrawingCanvas
                  size={canvasSize}
                  strokes={entry!.strokes}
                  userStrokes={strokes}
                  currentStrokeIndex={Math.min(
                    strokes.length,
                    Math.max(0, entry!.strokes.length - 1),
                  )}
                  showGhost={revealed}
                  ghostOpacity={status === 'ok' || phase === 'word_ok' ? 0.2 : 0.28}
                  showGuideStroke={false}
                  showStartMarker={false}
                  showDirectionArrow={false}
                  showStrokeNumbers={false}
                  locked={phase !== 'draw' || busy || status === 'ok'}
                  onStrokeComplete={(stroke) => onStrokeComplete(cell, stroke)}
                />
                <div className="napisanie-pad-strokes">
                  {strokes.length}/{entry!.strokeCount}
                </div>
              </div>
            )
          })}
        </div>

        <div className="practice-toolbar napisanie-toolbar">
          {phase === 'draw' && (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={undoActive}
                disabled={!activeHasStrokes || busy}
              >
                Отменить черту
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={clearActive}
                disabled={!activeHasStrokes || busy}
              >
                Очистить поле
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={clearAll}
                disabled={!anyStrokes || busy}
              >
                Очистить всё
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={checkNow}
                disabled={!anyStrokes || busy}
              >
                Проверить
              </button>
              <button type="button" className="btn btn-ghost" onClick={toggleAllHints}>
                {anyHintOn ? 'Скрыть подсказки' : 'Подсказка'}
              </button>
              <button type="button" className="btn btn-ghost" onClick={goNextWord} disabled={busy}>
                Пропустить слово
              </button>
            </>
          )}
          {phase === 'fail' && (
            <>
              <button type="button" className="btn btn-primary" onClick={retryAfterFail}>
                Исправить
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setHintByCell(Array.from({ length: charCount }, () => true))
                  retryAfterFail()
                }}
              >
                Исправить с подсказкой
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  resetWord()
                }}
              >
                Начать заново
              </button>
              <button type="button" className="btn btn-ghost" onClick={goNextWord}>
                Пропустить слово
              </button>
            </>
          )}
          {phase === 'word_ok' && (
            <button type="button" className="btn btn-primary" onClick={goNextWord}>
              Следующее слово
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
