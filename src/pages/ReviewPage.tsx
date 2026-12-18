import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { KanjiEntry, StudyStatus } from '@/features/kanji/types'
import { getAllKanji } from '@/features/kanji/repository'
import { getAllProgress } from '@/features/progress/db'

export function ReviewPage() {
  const [items, setItems] = useState<Array<KanjiEntry & { status: StudyStatus }>>([])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [kanji, progress] = await Promise.all([getAllKanji(), getAllProgress()])
      const map = new Map(progress.map((p) => [p.kanjiId, p]))
      const review = kanji
        .map((k) => ({ ...k, status: map.get(k.id)?.status ?? ('not_started' as StudyStatus) }))
        .filter((k) => k.status === 'needs_review' || k.status === 'in_progress')
        .sort((a, b) => {
          const scoreA = map.get(a.id)?.lastScore ?? 0
          const scoreB = map.get(b.id)?.lastScore ?? 0
          return scoreA - scoreB
        })
      if (!cancelled) setItems(review)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="app-shell">
      <Link to="/" className="page-back">
        ← На главную
      </Link>
      <h1>Повторение</h1>
      <p style={{ color: 'var(--muted)', margin: '0.4rem 0 1rem' }}>
        Символы в процессе изучения и те, что требуют повторения.
      </p>
      {items.length === 0 ? (
        <p className="loading">Пока нет символов для повторения.</p>
      ) : (
        <div className="kanji-grid">
          {items.map((k) => (
            <Link key={k.id} to={`/practice/${k.id}?mode=free`} className="kanji-card">
              <div className="glyph">{k.character}</div>
              <div className="meaning">{k.meaningsRu[0]}</div>
              <span className={`status-pill ${k.status}`}>
                {k.status === 'needs_review' ? 'Повторение' : 'В процессе'}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
