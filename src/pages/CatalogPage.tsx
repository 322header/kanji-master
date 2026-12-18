import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import type { JlptLevel, KanjiEntry, StudyStatus } from '@/features/kanji/types'
import { getKanjiByLevel, searchKanji } from '@/features/kanji/repository'
import { getAllProgress, summarizeProgress } from '@/features/progress/db'
import { STATUS_LABEL_RU } from '@/features/progress/status'

type Filter = 'all' | StudyStatus
type SortKey = 'order' | 'strokes' | 'status'
type StrokeFilter = 'all' | '1-3' | '4-6' | '7-9' | '10+'

const STROKE_FILTERS: { id: StrokeFilter; label: string }[] = [
  { id: 'all', label: 'Все черты' },
  { id: '1-3', label: '1–3' },
  { id: '4-6', label: '4–6' },
  { id: '7-9', label: '7–9' },
  { id: '10+', label: '10+' },
]

function matchesStrokeFilter(count: number, strokes: StrokeFilter): boolean {
  if (strokes === 'all') return true
  if (strokes === '1-3') return count >= 1 && count <= 3
  if (strokes === '4-6') return count >= 4 && count <= 6
  if (strokes === '7-9') return count >= 7 && count <= 9
  return count >= 10
}

function parseStrokeFilter(raw: string | null): StrokeFilter {
  if (raw === '1-3' || raw === '4-6' || raw === '7-9' || raw === '10+') return raw
  return 'all'
}

export function CatalogPage() {
  const { level = 'N5' } = useParams()
  const jlpt = (level === 'N4' ? 'N4' : 'N5') as JlptLevel
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const [list, setList] = useState<KanjiEntry[]>([])
  const [progressMap, setProgressMap] = useState<Record<string, StudyStatus>>({})
  const [summary, setSummary] = useState({ learned: 0, total: 0 })
  const [reloadToken, setReloadToken] = useState(0)

  const query = searchParams.get('q') ?? ''
  const filter = (searchParams.get('filter') as Filter) || 'all'
  const sort = (searchParams.get('sort') as SortKey) || 'order'
  const strokes = parseStrokeFilter(searchParams.get('strokes'))

  const refreshProgress = useCallback(() => {
    setReloadToken((n) => n + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const kanji = await getKanjiByLevel(jlpt)
      const progress = await getAllProgress()
      const sum = await summarizeProgress(kanji.map((k) => k.id))
      if (cancelled) return
      setList(kanji)
      setProgressMap(
        Object.fromEntries(progress.map((p) => [p.kanjiId, p.status])),
      )
      setSummary({ learned: sum.learned, total: sum.total })
    })()
    return () => {
      cancelled = true
    }
  }, [jlpt, location.key, reloadToken])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshProgress()
    }
    window.addEventListener('focus', refreshProgress)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('focus', refreshProgress)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refreshProgress])

  const visible = useMemo(() => {
    let rows = searchKanji(list, query)
    if (filter !== 'all') {
      rows = rows.filter((k) => (progressMap[k.id] ?? 'not_started') === filter)
    }
    if (strokes !== 'all') {
      rows = rows.filter((k) => matchesStrokeFilter(k.strokeCount, strokes))
    }
    const statusRank: Record<StudyStatus, number> = {
      needs_review: 0,
      in_progress: 1,
      not_started: 2,
      learned: 3,
    }
    rows = [...rows]
    if (sort === 'strokes') rows.sort((a, b) => a.strokeCount - b.strokeCount)
    else if (sort === 'status') {
      rows.sort(
        (a, b) =>
          statusRank[(progressMap[a.id] as StudyStatus) ?? 'not_started'] -
          statusRank[(progressMap[b.id] as StudyStatus) ?? 'not_started'],
      )
    } else rows.sort((a, b) => a.studyOrder - b.studyOrder)
    return rows
  }, [list, query, filter, strokes, sort, progressMap])

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams)
    const isDefault =
      !value ||
      (key === 'filter' && value === 'all') ||
      (key === 'sort' && value === 'order') ||
      (key === 'strokes' && value === 'all')
    if (isDefault) {
      if (key === 'q' && !value) next.delete('q')
      else if (key !== 'q') next.delete(key)
      else next.set(key, value)
    } else next.set(key, value)
    if (key === 'q' && value) next.set('q', value)
    if (key === 'q' && !value) next.delete('q')
    setSearchParams(next, { replace: true })
  }

  return (
    <div className="app-shell">
      <Link to="/" className="page-back">
        ← На главную
      </Link>

      <header className="catalog-header">
        <div>
          <h1>JLPT {jlpt}</h1>
          <p style={{ color: 'var(--muted)', marginTop: '0.35rem' }}>
            {summary.total} иероглифов · изучено {summary.learned}
          </p>
          <div
            className="action-row"
            style={{ marginTop: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}
          >
            {summary.learned > 0 && (
              <Link className="btn btn-secondary" to="/recall">
                По значению
              </Link>
            )}
            <Link className="btn btn-secondary" to="/napisanie">
              Написание
            </Link>
          </div>
        </div>

        <div className="progress-bar">
          <span
            style={{
              width: `${summary.total ? (summary.learned / summary.total) * 100 : 0}%`,
            }}
          />
        </div>

        <div className="catalog-tools">
          <input
            value={query}
            onChange={(e) => setParam('q', e.target.value)}
            placeholder="Поиск: кандзи, значение, чтение…"
            aria-label="Поиск"
          />
          <select
            value={sort}
            onChange={(e) => setParam('sort', e.target.value)}
            aria-label="Сортировка"
          >
            <option value="order">По учебному порядку</option>
            <option value="strokes">По числу черт</option>
            <option value="status">По статусу</option>
          </select>
          <select
            value={jlpt}
            onChange={(e) => navigate(`/catalog/${e.target.value}`)}
            aria-label="Уровень"
          >
            <option value="N5">N5</option>
            <option value="N4">N4</option>
          </select>
        </div>

        <div className="filter-row" aria-label="Фильтр по статусу">
          {(
            [
              ['all', 'Все'],
              ['not_started', 'Не изученные'],
              ['in_progress', 'В процессе'],
              ['learned', 'Изученные'],
              ['needs_review', 'Повторение'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`chip ${filter === id ? 'active' : ''}`}
              onClick={() => setParam('filter', id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="filter-row" aria-label="Фильтр по числу черт">
          {STROKE_FILTERS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className={`chip ${strokes === id ? 'active' : ''}`}
              onClick={() => setParam('strokes', id)}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <div className="kanji-grid">
        {visible.map((k) => {
          const status = (progressMap[k.id] ?? 'not_started') as StudyStatus
          return (
            <Link key={k.id} to={`/kanji/${k.id}`} className="kanji-card">
              <div className="glyph">{k.character}</div>
              <div className="meaning">{k.meaningsRu[0] ?? '—'}</div>
              <div className="meta">
                {k.strokeCount} черт · {k.jlptLevel}
              </div>
              <span className={`status-pill ${status}`}>
                {status === 'needs_review' ? 'Повторение' : STATUS_LABEL_RU[status]}
              </span>
            </Link>
          )
        })}
      </div>

      {visible.length === 0 && (
        <p className="loading">Ничего не найдено. Измените фильтр или запрос.</p>
      )}
    </div>
  )
}
