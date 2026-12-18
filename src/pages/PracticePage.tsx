import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import type {
  KanjiEntry,
  PracticeMode,
  UserStroke,
  ValidationResult,
} from '@/features/kanji/types'
import { getKanjiById } from '@/features/kanji/repository'
import { DrawingCanvas } from '@/features/drawing/DrawingCanvas'
import { StrokeAnimator } from '@/features/drawing/StrokeAnimator'
import { validateKanji, validateSingleStrokeStep } from '@/features/validation'
import { recordAttempt } from '@/features/progress/db'

const MODE_LABEL: Record<Exclude<PracticeMode, 'recall'>, string> = {
  guided: 'Обучение',
  tracing: 'Обведение',
  free: 'Самостоятельно',
}

export function PracticePage() {
  const { id = '' } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const rawMode = searchParams.get('mode')
  const mode: Exclude<PracticeMode, 'recall'> =
    rawMode === 'tracing' || rawMode === 'free' || rawMode === 'guided'
      ? rawMode
      : 'guided'

  const [kanji, setKanji] = useState<KanjiEntry | null>(null)
  const [stage, setStage] = useState<'demo' | 'write'>('demo')
  const [userStrokes, setUserStrokes] = useState<UserStroke[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)
  const [hideHint, setHideHint] = useState(false)
  const [busy, setBusy] = useState(false)
  const [canvasSize, setCanvasSize] = useState(420)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const entry = await getKanjiById(id)
      if (cancelled) return
      setKanji(entry ?? null)
    })()
    return () => {
      cancelled = true
    }
  }, [id])

  useEffect(() => {
    setUserStrokes([])
    setCurrentIndex(0)
    setFeedback(null)
    // Free mode skips the demo stage; guided/tracing start with animation.
    setStage(mode === 'free' ? 'write' : 'demo')
    setHideHint(mode === 'free')
  }, [id, mode])

  useEffect(() => {
    const updateSize = () => {
      const w = window.innerWidth
      const h = window.innerHeight
      // Leave room for toolbar/hints on iPad portrait and landscape.
      const byWidth = Math.min(460, Math.max(260, w - 48))
      const byHeight = Math.max(240, Math.min(460, h - 280))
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

  if (!kanji) return <div className="app-shell loading">Загрузка упражнения…</div>

  const setMode = (next: Exclude<PracticeMode, 'recall'>) => {
    const params = new URLSearchParams(searchParams)
    params.set('mode', next)
    setSearchParams(params, { replace: true })
  }

  const reset = () => {
    setUserStrokes([])
    setCurrentIndex(0)
    setFeedback(null)
  }

  const undo = () => {
    setUserStrokes((prev) => {
      const next = prev.slice(0, -1)
      setCurrentIndex(next.length)
      return next
    })
    setFeedback(null)
  }

  const finishAttempt = async (strokes: UserStroke[], result: ValidationResult) => {
    setBusy(true)
    const progress = await recordAttempt({
      kanjiId: kanji.id,
      score: result.overallScore,
      mode,
      mistakeCodes: result.strokeResults
        .filter((s) => s.issues.length)
        .map((s) => ({ strokeIndex: s.strokeIndex, codes: s.issues })),
    })
    setBusy(false)
    navigate(`/result/${kanji.id}`, {
      state: {
        result,
        userStrokes: strokes,
        mode,
        progress,
      },
    })
  }

  const onStrokeComplete = async (stroke: UserStroke) => {
    if (busy) return

    if (mode === 'guided') {
      const ref = kanji.strokes[currentIndex]
      if (!ref) return
      const step = validateSingleStrokeStep(ref, stroke)
      if (!step.passed) {
        setFeedback({
          ok: false,
          text: `Черта ${currentIndex + 1}: ${step.issues.join(', ') || 'попробуйте ещё раз'}`,
        })
        return
      }
      const nextStrokes = [...userStrokes, stroke]
      setUserStrokes(nextStrokes)
      setFeedback({ ok: true, text: `Черта ${currentIndex + 1} принята` })
      if (nextStrokes.length >= kanji.strokes.length) {
        const result = validateKanji(kanji, nextStrokes)
        await finishAttempt(nextStrokes, result)
      } else {
        setCurrentIndex(nextStrokes.length)
      }
      return
    }

    // tracing & free: collect all strokes, validate at the end (or when count matches)
    const nextStrokes = [...userStrokes, stroke]
    setUserStrokes(nextStrokes)
    setCurrentIndex(Math.min(nextStrokes.length, kanji.strokes.length - 1))
    setFeedback({
      ok: true,
      text: `Черта ${nextStrokes.length} из ${kanji.strokes.length}`,
    })

    if (nextStrokes.length >= kanji.strokes.length) {
      const result = validateKanji(kanji, nextStrokes)
      await finishAttempt(nextStrokes, result)
    }
  }

  const checkNow = async () => {
    const result = validateKanji(kanji, userStrokes)
    await finishAttempt(userStrokes, result)
  }

  return (
    <div className="app-shell">
      <Link to={`/kanji/${kanji.id}`} className="page-back">
        ← К карточке {kanji.character}
      </Link>

      <div className="practice-layout">
        <h1 style={{ fontSize: '1.5rem' }}>
          {kanji.character} · {MODE_LABEL[mode]}
        </h1>

        <div className="mode-tabs">
          {(['guided', 'tracing', 'free'] as const).map((m) => (
            <button
              key={m}
              type="button"
              className={`chip ${mode === m ? 'active' : ''}`}
              onClick={() => setMode(m)}
            >
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>

        {stage === 'demo' && mode !== 'free' ? (
          <>
            <p className="practice-hint">Сначала посмотрите правильный порядок черт.</p>
            <StrokeAnimator strokes={kanji.strokes} size={canvasSize} />
            <button type="button" className="btn btn-primary" onClick={() => setStage('write')}>
              Перейти к написанию
            </button>
          </>
        ) : (
          <>
            <p className="practice-hint">
              {mode === 'guided' &&
                `Напишите черту ${currentIndex + 1} из ${kanji.strokes.length}. Начинайте от зелёной точки.`}
              {mode === 'tracing' &&
                'Обведите полупрозрачный образец по порядку черт.'}
              {mode === 'free' &&
                'Напишите иероглиф самостоятельно, без образца.'}
            </p>

            <div
              className={`feedback-toast ${feedback ? (feedback.ok ? 'ok' : 'bad') : ''}`}
            >
              {feedback?.text ?? ' '}
            </div>

            <DrawingCanvas
              size={canvasSize}
              strokes={kanji.strokes}
              userStrokes={userStrokes}
              currentStrokeIndex={Math.min(currentIndex, kanji.strokes.length - 1)}
              showGhost={mode !== 'free' && !hideHint}
              ghostOpacity={mode === 'tracing' ? 0.28 : 0.16}
              showGuideStroke={mode === 'guided' && !hideHint}
              showStartMarker={mode === 'guided'}
              showDirectionArrow={mode === 'guided'}
              showStrokeNumbers={mode === 'guided'}
              onStrokeComplete={onStrokeComplete}
            />

            <div className="practice-toolbar">
              <button type="button" className="btn btn-secondary" onClick={undo} disabled={!userStrokes.length}>
                Отменить черту
              </button>
              <button type="button" className="btn btn-secondary" onClick={reset}>
                Очистить
              </button>
              {mode !== 'free' && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setHideHint((v) => !v)}
                >
                  {hideHint ? 'Показать подсказку' : 'Скрыть подсказку'}
                </button>
              )}
              {mode !== 'guided' && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={checkNow}
                  disabled={!userStrokes.length || busy}
                >
                  Проверить
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
