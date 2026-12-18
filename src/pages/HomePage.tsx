import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ProgressBackupPanel } from '@/components/ProgressBackupPanel'
import { getDbCounts, getKanjiByLevel } from '@/features/kanji/repository'
import {
  getContinueTarget,
  summarizeProgress,
} from '@/features/progress/db'

interface LevelStats {
  total: number
  learned: number
  needsReview: number
}

export function HomePage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [ready, setReady] = useState(false)
  const [counts, setCounts] = useState({ N5: 0, N4: 0, total: 0 })
  const [n5, setN5] = useState<LevelStats>({ total: 0, learned: 0, needsReview: 0 })
  const [n4, setN4] = useState<LevelStats>({ total: 0, learned: 0, needsReview: 0 })
  const [continueId, setContinueId] = useState<string | null>(null)
  const [hasProgress, setHasProgress] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)

  const refreshProgress = useCallback(() => {
    setReloadToken((n) => n + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const dbCounts = await getDbCounts()
      const n5List = await getKanjiByLevel('N5')
      const n4List = await getKanjiByLevel('N4')
      const n5Sum = await summarizeProgress(n5List.map((k) => k.id))
      const n4Sum = await summarizeProgress(n4List.map((k) => k.id))
      const allIds = [...n5List, ...n4List].map((k) => k.id)
      const cont = await getContinueTarget(allIds)
      if (cancelled) return
      setCounts(dbCounts)
      setN5({
        total: n5Sum.total,
        learned: n5Sum.learned,
        needsReview: n5Sum.needsReview,
      })
      setN4({
        total: n4Sum.total,
        learned: n4Sum.learned,
        needsReview: n4Sum.needsReview,
      })
      setContinueId(cont)
      setHasProgress(n5Sum.learned + n5Sum.inProgress + n4Sum.learned + n4Sum.inProgress > 0)
      setReady(true)
    })()
    return () => {
      cancelled = true
    }
  }, [reloadToken])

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

  // Meowth nav → «Прогресс» lands on /#progress-backup
  useEffect(() => {
    if (location.hash !== '#progress-backup') return
    const el = document.getElementById('progress-backup')
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [location.hash, ready])

  const totalLearned = n5.learned + n4.learned
  const totalReview = n5.needsReview + n4.needsReview

  return (
    <div className="app-shell">
      <section className="home-hero">
        <div className="brand">KANJI MASTER</div>
        <h1>Учитесь писать японские иероглифы правильно</h1>
        <p>
          Интерактивный учебник JLPT N5 и N4: порядок черт, рукописная практика и
          геометрическая проверка каждой линии.
        </p>
        <div className="hero-actions">
          {hasProgress && continueId ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate(`/kanji/${continueId}`)}
            >
              Продолжить обучение
            </button>
          ) : (
            <Link className="btn btn-primary" to="/catalog/N5">
              Начать с N5
            </Link>
          )}
          <Link className="btn btn-secondary" to="/recall">
            По значению
          </Link>
          <Link className="btn btn-secondary" to="/napisanie">
            Написание
          </Link>
          {totalReview > 0 && (
            <Link className="btn btn-secondary" to="/review">
              Повторить сложные
            </Link>
          )}
        </div>
      </section>

      <section className="home-section">
        <h2>Выберите уровень</h2>
        <div className="level-grid">
          <Link to="/catalog/N5" className="level-card n5">
            <div className="level-kicker">Начальный уровень</div>
            <h3>JLPT N5</h3>
            <p>Базовые кандзи для первых шагов в японском письме.</p>
            <div className="progress-bar">
              <span
                style={{
                  width: `${n5.total ? (n5.learned / n5.total) * 100 : 0}%`,
                  background: 'var(--n5)',
                }}
              />
            </div>
            <div className="meta-row">
              <span>{ready ? `${counts.N5 || n5.total} кандзи` : '…'}</span>
              <span>
                {ready ? `${n5.learned}/${n5.total || counts.N5} изучено` : 'загрузка'}
              </span>
            </div>
          </Link>

          <Link to="/catalog/N4" className="level-card n4">
            <div className="level-kicker">Следующий уровень</div>
            <h3>JLPT N4</h3>
            <p>Расширение словаря и более сложные формы написания.</p>
            <div className="progress-bar">
              <span
                style={{
                  width: `${n4.total ? (n4.learned / n4.total) * 100 : 0}%`,
                  background: 'var(--n4)',
                }}
              />
            </div>
            <div className="meta-row">
              <span>{ready ? `${counts.N4 || n4.total} кандзи` : '…'}</span>
              <span>
                {ready ? `${n4.learned}/${n4.total || counts.N4} изучено` : 'загрузка'}
              </span>
            </div>
          </Link>
        </div>

        <div className="stats-strip">
          <div className="stat-box">
            <strong>{ready ? totalLearned : '—'}</strong>
            <span>изучено</span>
          </div>
          <div className="stat-box">
            <strong>{ready ? totalReview : '—'}</strong>
            <span>требуют повторения</span>
          </div>
          <div className="stat-box">
            <strong>{ready ? counts.total : '—'}</strong>
            <span>в локальной базе</span>
          </div>
        </div>
      </section>

      <ProgressBackupPanel onChanged={refreshProgress} />
    </div>
  )
}
