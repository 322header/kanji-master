import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import type {
  KanjiEntry,
  KanjiProgress,
  PracticeMode,
  UserStroke,
  ValidationResult,
} from '@/features/kanji/types'
import { getKanjiById, getNeighborIds } from '@/features/kanji/repository'
import { DrawingCanvas } from '@/features/drawing/DrawingCanvas'
import { getProgress } from '@/features/progress/db'
import {
  LEARNED_SCORE_THRESHOLD,
  STATUS_LABEL_RU,
} from '@/features/progress/status'
import { KANJI_VIEWBOX } from '@/features/kanji/types'

interface ResultState {
  result: ValidationResult
  userStrokes: UserStroke[]
  mode: PracticeMode
  progress?: KanjiProgress
}

function statusBanner(progress: KanjiProgress, mode: PracticeMode, score: number) {
  if (progress.status === 'learned') {
    return {
      kind: 'learned' as const,
      title: 'Символ изучен',
      text: 'Прогресс сохранён. В каталоге и на главной статус — «Изучен».',
    }
  }
  if (progress.status === 'needs_review') {
    return {
      kind: 'review' as const,
      title: 'Требует повторения',
      text: 'Оценка ниже порога повторения. Статус обновлён — символ снова в списке сложных.',
    }
  }
  const freeHint =
    mode === 'recall'
      ? ' Режим «По значению» обновляет оценку изученных символов, но не открывает «Изучен» с нуля.'
      : mode !== 'free'
        ? ` Чтобы отметить «Изучен», напишите в режиме «Самостоятельно» на ≥ ${LEARNED_SCORE_THRESHOLD}, либо пройдите обучение и обведение с такой же оценкой.`
        : score < LEARNED_SCORE_THRESHOLD
          ? ` Для «Изучен» нужно ≥ ${LEARNED_SCORE_THRESHOLD} в самостоятельном написании.`
          : ''
  return {
    kind: 'progress' as const,
    title: 'Прогресс обновлён',
    text: `Статус: «${STATUS_LABEL_RU[progress.status]}».${freeHint}`,
  }
}

export function ResultPage() {
  const { id = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const state = location.state as ResultState | null

  const [kanji, setKanji] = useState<KanjiEntry | null>(null)
  const [nextId, setNextId] = useState<string | null>(null)
  const [progress, setProgress] = useState<KanjiProgress | null>(
    state?.progress ?? null,
  )

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const entry = await getKanjiById(id)
      if (!entry || cancelled) return
      setKanji(entry)
      const [neighbors, stored] = await Promise.all([
        getNeighborIds(entry.id, entry.jlptLevel),
        getProgress(entry.id),
      ])
      if (cancelled) return
      setNextId(neighbors.next)
      // Prefer freshly persisted row so refresh/back still shows truth from IndexedDB.
      setProgress(stored)
    })()
    return () => {
      cancelled = true
    }
  }, [id])

  if (!state?.result) {
    return (
      <div className="app-shell">
        <p className="error">Нет данных результата. Сначала выполните упражнение.</p>
        <Link className="btn btn-primary" to={`/practice/${id}`}>
          К тренировке
        </Link>
      </div>
    )
  }

  if (!kanji) return <div className="app-shell loading">Загрузка…</div>

  const { result, userStrokes, mode } = state
  const liveProgress = progress ?? state.progress ?? null
  const banner = liveProgress
    ? statusBanner(liveProgress, mode, result.overallScore)
    : null

  const overlays = [
    ...kanji.strokes.map((s) => ({
      points: s.samples,
      color: 'rgba(15, 122, 95, 0.45)',
      width: 2.2,
    })),
    ...userStrokes.map((s) => ({
      points: s.points,
      color: 'rgba(185, 28, 28, 0.75)',
      width: 2.8,
    })),
  ]

  return (
    <div className="app-shell">
      <Link to={`/kanji/${kanji.id}`} className="page-back">
        ← К информации
      </Link>

      <div className="result-panel">
        <div className="score-hero">
          <div style={{ fontFamily: 'var(--font-jp)', fontSize: '3.5rem' }}>
            {kanji.character}
          </div>
          <div className="score">{result.overallScore}/100</div>
          <p style={{ color: 'var(--muted)', marginTop: '0.35rem' }}>
            Режим:{' '}
            {mode === 'guided'
              ? 'обучение'
              : mode === 'tracing'
                ? 'обведение'
                : mode === 'recall'
                  ? 'по значению'
                  : 'самостоятельно'}
            {' · '}
            верных черт: {result.correctStrokeCount}/{kanji.strokeCount}
            {' · '}
            ошибок: {result.errorCount}
          </p>
        </div>

        {banner && (
          <div
            className={`result-status-banner ${banner.kind}`}
            role="status"
            aria-live="polite"
          >
            <strong>{banner.title}</strong>
            {liveProgress && (
              <span className={`status-pill ${liveProgress.status}`}>
                {STATUS_LABEL_RU[liveProgress.status]}
              </span>
            )}
            <p>{banner.text}</p>
          </div>
        )}

        <div className="score-grid">
          <div className="score-cell">
            <strong>{result.averages.startPoint}</strong>
            <span>Начало</span>
          </div>
          <div className="score-cell">
            <strong>{result.averages.endPoint}</strong>
            <span>Конец</span>
          </div>
          <div className="score-cell">
            <strong>{result.averages.direction}</strong>
            <span>Направление</span>
          </div>
          <div className="score-cell">
            <strong>{result.averages.geometry}</strong>
            <span>Геометрия</span>
          </div>
          <div className="score-cell">
            <strong>{result.averages.proportions}</strong>
            <span>Пропорции</span>
          </div>
          <div className="score-cell">
            <strong>{result.averages.order}</strong>
            <span>Порядок</span>
          </div>
        </div>

        <div className="compare-wrap">
          <DrawingCanvas
            size={Math.min(360, typeof window !== 'undefined' ? window.innerWidth - 64 : 360)}
            strokes={kanji.strokes}
            userStrokes={[]}
            currentStrokeIndex={0}
            showGhost
            ghostOpacity={0.15}
            showGuideStroke={false}
            showStartMarker={false}
            locked
            onStrokeComplete={() => undefined}
            overlayStrokes={overlays}
          />
        </div>
        <p style={{ textAlign: 'center', color: 'var(--muted)', fontSize: '0.9rem' }}>
          Зелёный — эталон KanjiVG, красный — ваш след. ViewBox {KANJI_VIEWBOX}×
          {KANJI_VIEWBOX}.
        </p>

        <h3 style={{ marginTop: '1rem' }}>Рекомендации</h3>
        <ul className="recommendations">
          {result.recommendations.map((r, i) => (
            <li key={`rec-${i}`}>{r}</li>
          ))}
          {result.orderIssues.length > 0 && (
            <li>Проблемы порядка: {result.orderIssues.join(', ')}</li>
          )}
        </ul>

        <div className="action-row" style={{ justifyContent: 'center' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate(`/practice/${kanji.id}?mode=${mode}`)}
          >
            Повторить написание
          </button>
          {banner?.kind !== 'learned' && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => navigate(`/practice/${kanji.id}?mode=free`)}
            >
              Самостоятельно (≥{LEARNED_SCORE_THRESHOLD})
            </button>
          )}
          {nextId && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => navigate(`/kanji/${nextId}`)}
            >
              Следующий иероглиф
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => navigate(`/kanji/${kanji.id}`)}
          >
            К информации
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => navigate(`/catalog/${kanji.jlptLevel}`)}
          >
            В каталог
          </button>
        </div>
      </div>
    </div>
  )
}
