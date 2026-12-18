import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ExampleKanjiTip } from '@/components/ExampleKanjiTip'
import type { KanjiEntry, KanjiProgress } from '@/features/kanji/types'
import { getAllKanji, getKanjiById, getNeighborIds } from '@/features/kanji/repository'
import { getProgress } from '@/features/progress/db'
import { STATUS_LABEL_RU } from '@/features/progress/status'
import { StrokeAnimator } from '@/features/drawing/StrokeAnimator'

export function DetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [kanji, setKanji] = useState<KanjiEntry | null>(null)
  const [progress, setProgress] = useState<KanjiProgress | null>(null)
  const [byChar, setByChar] = useState<Map<string, KanjiEntry>>(new Map())
  const [neighbors, setNeighbors] = useState<{ prev: string | null; next: string | null }>({
    prev: null,
    next: null,
  })
  const [showAnimation, setShowAnimation] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const entry = await getKanjiById(id)
      if (!entry) {
        if (!cancelled) setError('Иероглиф не найден')
        return
      }
      const [p, n, all] = await Promise.all([
        getProgress(entry.id),
        getNeighborIds(entry.id, entry.jlptLevel),
        getAllKanji(),
      ])
      if (cancelled) return
      setKanji(entry)
      setProgress(p)
      setNeighbors(n)
      setByChar(new Map(all.map((k) => [k.character, k])))
      setShowAnimation(false)
      setError(null)
    })()
    return () => {
      cancelled = true
    }
  }, [id])

  useEffect(() => {
    const reload = () => {
      if (!id) return
      void getProgress(id).then(setProgress)
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') reload()
    }
    window.addEventListener('focus', reload)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('focus', reload)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [id])

  if (error) return <div className="app-shell error">{error}</div>
  if (!kanji || !progress) return <div className="app-shell loading">Загрузка…</div>

  return (
    <div className="app-shell">
      <Link to={`/catalog/${kanji.jlptLevel}`} className="page-back">
        ← В каталог {kanji.jlptLevel}
      </Link>

      <div className="detail-layout">
        <div className="detail-glyph-panel">
          <div className="detail-glyph">{kanji.character}</div>
          <p style={{ marginTop: '0.5rem', color: 'var(--muted)' }}>
            {kanji.jlptLevel} · {kanji.strokeCount} черт · {STATUS_LABEL_RU[progress.status]}
          </p>
          {showAnimation ? (
            <div style={{ marginTop: '1rem' }}>
              <StrokeAnimator strokes={kanji.strokes} size={280} />
            </div>
          ) : null}
        </div>

        <div className="detail-info">
          <div className="info-block">
            <h3>Значения</h3>
            <p style={{ fontSize: '1.2rem', fontWeight: 600 }}>
              {kanji.meaningsRu.join(', ')}
            </p>
            {kanji.meaningsEn.length > 0 && (
              <p style={{ color: 'var(--muted)', marginTop: '0.35rem' }}>
                EN: {kanji.meaningsEn.join(', ')}
              </p>
            )}
          </div>

          <div className="info-block">
            <h3>音読み (он)</h3>
            <div className="reading-list">
              {kanji.onReadings.length
                ? kanji.onReadings.map((r, i) => <span key={`on-${i}-${r}`}>{r}</span>)
                : <span style={{ color: 'var(--muted)' }}>нет</span>}
            </div>
          </div>

          <div className="info-block">
            <h3>訓読み (кун)</h3>
            <div className="reading-list">
              {kanji.kunReadings.length
                ? kanji.kunReadings.map((r, i) => <span key={`kun-${i}-${r}`}>{r}</span>)
                : <span style={{ color: 'var(--muted)' }}>нет</span>}
            </div>
          </div>

          <div className="info-block">
            <h3>Примеры слов</h3>
            <div className="example-list">
              {kanji.examples.length === 0 && (
                <p style={{ color: 'var(--muted)' }}>
                  Достоверных примеров со словарным русским глоссом пока нет.
                </p>
              )}
              {kanji.examples.map((ex, ei) => (
                <div key={`${ex.word}-${ex.reading}-${ei}`} className="example-item">
                  <ExampleKanjiTip
                    word={ex.word}
                    highlightChar={kanji.character}
                    byChar={byChar}
                  />
                  <div style={{ fontFamily: 'var(--font-jp)', color: 'var(--ink-soft)' }}>
                    {ex.reading}
                  </div>
                  <div>
                    {ex.meaningRu}
                    {ex.verified === false && (
                      <span className="unverified-tag"> · непроверено</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="action-row">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowAnimation((v) => !v)}
            >
              {showAnimation ? 'Скрыть анимацию' : 'Посмотреть порядок черт'}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate(`/practice/${kanji.id}`)}
            >
              Тренировать написание
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={!neighbors.prev}
              onClick={() => neighbors.prev && navigate(`/kanji/${neighbors.prev}`)}
            >
              ← Предыдущий
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={!neighbors.next}
              onClick={() => neighbors.next && navigate(`/kanji/${neighbors.next}`)}
            >
              Следующий →
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
