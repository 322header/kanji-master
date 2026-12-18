import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { KanjiEntry, UserStroke, ValidationResult } from '@/features/kanji/types'
import { getAllKanji } from '@/features/kanji/repository'
import { DrawingCanvas } from '@/features/drawing/DrawingCanvas'
import { validateKanji } from '@/features/validation'
import { getAllProgress, recordAttempt } from '@/features/progress/db'
import { LEARNED_SCORE_THRESHOLD } from '@/features/progress/status'

/** Failed checks before the translucent outline hint is offered. */
const HINT_AFTER_FAILS = 2

function shuffle<T>(items: T[]): T[] {
  const next = [...items]
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[next[i], next[j]] = [next[j], next[i]]
  }
  return next
}

type RoundPhase = 'draw' | 'success' | 'fail'

export function RecallPage() {
  const [pool, setPool] = useState<KanjiEntry[] | null>(null)
  const [index, setIndex] = useState(0)
  const [userStrokes, setUserStrokes] = useState<UserStroke[]>([])
  const [failCount, setFailCount] = useState(0)
  const [hintOffered, setHintOffered] = useState(false)
  const [showHint, setShowHint] = useState(false)
  const [phase, setPhase] = useState<RoundPhase>('draw')
  const [lastResult, setLastResult] = useState<ValidationResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [canvasSize, setCanvasSize] = useState(480)
  const [doneCount, setDoneCount] = useState(0)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [kanji, progress] = await Promise.all([getAllKanji(), getAllProgress()])
      const learnedIds = new Set(
        progress.filter((p) => p.status === 'learned').map((p) => p.kanjiId),
      )
      const learned = shuffle(kanji.filter((k) => learnedIds.has(k.id)))
      if (!cancelled) setPool(learned)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const updateSize = () => {
      const w = window.innerWidth
      const h = window.innerHeight
      // Leave room for meaning + on/kun reading cards above the canvas.
      const byWidth = Math.min(560, Math.max(280, w - 40))
      const byHeight = Math.max(260, Math.min(520, h - 340))
      setCanvasSize(Math.min(byWidth, byHeight))
    }
    updateSize()
    window.addEventListener('resize', updateSize)
    window.addEventListener('orientationchange', updateSize)
    return () => {
      window.removeEventListener('resize', updateSize)
      window.removeEventListener('orientationchange', updateSize)
    }
  }, [])

  const kanji = pool && pool.length > 0 ? pool[index % pool.length] : null

  const meaningPrompt = useMemo(() => {
    if (!kanji) return ''
    return kanji.meaningsRu.filter(Boolean).join(' · ') || '—'
  }, [kanji])

  const resetRound = useCallback(() => {
    setUserStrokes([])
    setFailCount(0)
    setHintOffered(false)
    setShowHint(false)
    setPhase('draw')
    setLastResult(null)
  }, [])

  const goNext = useCallback(() => {
    if (!pool || pool.length === 0) return
    setIndex((i) => (i + 1) % pool.length)
    setDoneCount((n) => n + 1)
    resetRound()
  }, [pool, resetRound])

  const skip = () => {
    // Skip does not write IndexedDB — progress from earlier checks stays as saved.
    goNext()
  }

  const undo = () => {
    if (phase !== 'draw') return
    setUserStrokes((prev) => prev.slice(0, -1))
  }

  const clear = () => {
    if (phase !== 'draw') return
    setUserStrokes([])
  }

  const onStrokeComplete = (stroke: UserStroke) => {
    if (busy || phase !== 'draw' || !kanji) return
    setUserStrokes((prev) => {
      if (prev.length >= kanji.strokes.length) return prev
      return [...prev, stroke]
    })
  }

  const checkNow = async () => {
    if (!kanji || busy || phase !== 'draw') return
    setBusy(true)
    const result = validateKanji(kanji, userStrokes)
    setLastResult(result)

    const progress = await recordAttempt({
      kanjiId: kanji.id,
      score: result.overallScore,
      mode: 'recall',
      mistakeCodes: result.strokeResults
        .filter((s) => s.issues.length)
        .map((s) => ({ strokeIndex: s.strokeIndex, codes: s.issues })),
    })
    void progress

    const passed = result.overallScore >= LEARNED_SCORE_THRESHOLD
    if (passed) {
      setPhase('success')
    } else {
      const nextFails = failCount + 1
      setFailCount(nextFails)
      if (nextFails >= HINT_AFTER_FAILS) setHintOffered(true)
      setPhase('fail')
    }
    setBusy(false)
  }

  const retryAfterFail = () => {
    setUserStrokes([])
    setPhase('draw')
    setLastResult(null)
  }

  if (pool === null) {
    return <div className="app-shell loading">Загрузка режима «По значению»…</div>
  }

  if (pool.length === 0) {
    return (
      <div className="app-shell">
        <Link to="/" className="page-back">
          ← На главную
        </Link>
        <div className="recall-empty">
          <h1>По значению</h1>
          <p>
            Пока нет кандзи со статусом «Изучен». Пройдите упражнения в режиме обучения
            или самостоятельного написания — этот режим откроется для уже выученных
            символов.
          </p>
          <div className="action-row" style={{ justifyContent: 'center', marginTop: '1.25rem' }}>
            <Link className="btn btn-primary" to="/catalog/N5">
              К каталогу N5
            </Link>
            <Link className="btn btn-secondary" to="/">
              На главную
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (!kanji) {
    return <div className="app-shell loading">Загрузка…</div>
  }

  return (
    <div className="app-shell recall-shell">
      <div className="recall-topbar">
        <Link to="/" className="page-back">
          ← Выйти
        </Link>
        <span className="recall-session-meta">
          Изученных в пуле: {pool.length}
          {doneCount > 0 ? ` · пройдено в сессии: ${doneCount}` : ''}
        </span>
      </div>

      <div className="recall-layout">
        <p className="recall-kicker">По значению · вспомните и напишите</p>
        <h1 className="recall-meaning">{meaningPrompt}</h1>

        <div className="recall-readings" aria-label="Чтения">
          <div className="info-block recall-reading-block">
            <h3>音読み (он)</h3>
            <div className="reading-list">
              {kanji.onReadings.length
                ? kanji.onReadings.map((r, i) => (
                    <span key={`on-${i}-${r}`}>{r}</span>
                  ))
                : null}
            </div>
          </div>
          <div className="info-block recall-reading-block">
            <h3>訓読み (кун)</h3>
            <div className="reading-list">
              {kanji.kunReadings.length
                ? kanji.kunReadings.map((r, i) => (
                    <span key={`kun-${i}-${r}`}>{r}</span>
                  ))
                : null}
            </div>
          </div>
        </div>

        <p className="practice-hint recall-hint-line">
          {phase === 'draw' &&
            (showHint
              ? 'Подсказка включена: обведите полупрозрачный образец.'
              : 'Напишите иероглиф по значению. Без примеров слов и словаря.')}
          {phase === 'success' && 'Верно! Прогресс сохранён.'}
          {phase === 'fail' && 'Пока неверно — можно попробовать снова или пропустить.'}
        </p>

        <div
          className={`feedback-toast ${
            phase === 'success' ? 'ok' : phase === 'fail' ? 'bad' : ''
          }`}
          role="status"
          aria-live="polite"
        >
          {phase === 'success' && lastResult
            ? `Успех · ${lastResult.overallScore}/100`
            : phase === 'fail' && lastResult
              ? `Неверно · ${lastResult.overallScore}/100 (нужно ≥ ${LEARNED_SCORE_THRESHOLD})`
              : userStrokes.length
                ? `Черт: ${userStrokes.length} / ${kanji.strokeCount}`
                : ' '}
        </div>

        {phase === 'success' && (
          <div className="recall-reveal" aria-label="Правильный символ">
            {kanji.character}
          </div>
        )}

        <DrawingCanvas
          size={canvasSize}
          strokes={kanji.strokes}
          userStrokes={userStrokes}
          currentStrokeIndex={Math.min(userStrokes.length, Math.max(0, kanji.strokes.length - 1))}
          showGhost={showHint || phase === 'success'}
          ghostOpacity={phase === 'success' ? 0.2 : 0.26}
          showGuideStroke={false}
          showStartMarker={false}
          showDirectionArrow={false}
          showStrokeNumbers={false}
          locked={phase !== 'draw' || busy}
          onStrokeComplete={onStrokeComplete}
        />

        <div className="practice-toolbar recall-toolbar">
          {phase === 'draw' && (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={undo}
                disabled={!userStrokes.length || busy}
              >
                Отменить черту
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={clear}
                disabled={!userStrokes.length || busy}
              >
                Очистить
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={checkNow}
                disabled={!userStrokes.length || busy}
              >
                Проверить
              </button>
              {hintOffered && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setShowHint((v) => !v)}
                >
                  {showHint ? 'Скрыть подсказку' : 'Показать подсказку'}
                </button>
              )}
              <button type="button" className="btn btn-ghost" onClick={skip} disabled={busy}>
                Пропустить
              </button>
            </>
          )}
          {phase === 'fail' && (
            <>
              <button type="button" className="btn btn-primary" onClick={retryAfterFail}>
                Ещё раз
              </button>
              {hintOffered && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setShowHint(true)
                    retryAfterFail()
                  }}
                >
                  Ещё раз с подсказкой
                </button>
              )}
              <button type="button" className="btn btn-ghost" onClick={skip}>
                Пропустить
              </button>
            </>
          )}
          {phase === 'success' && (
            <button type="button" className="btn btn-primary" onClick={goNext}>
              Следующий
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
