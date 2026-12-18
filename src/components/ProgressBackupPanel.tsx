import { useEffect, useId, useRef, useState } from 'react'
import {
  backupProgressNow,
  exportProgressToFile,
  getLastBackupAt,
  importProgressFromBackup,
  readBackupFile,
  type ImportMode,
} from '@/features/progress/backup'

function formatBackupTime(iso: string | null): string {
  if (!iso) return 'ещё не создавалась'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'ещё не создавалась'
  return new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Moscow',
  }).format(date)
}

interface ProgressBackupPanelProps {
  onChanged?: () => void
}

export function ProgressBackupPanel({ onChanged }: ProgressBackupPanelProps) {
  const fileInputId = useId()
  const fileRef = useRef<HTMLInputElement>(null)
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null)
  const [importMode, setImportMode] = useState<ImportMode>('merge')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const stamp = await getLastBackupAt()
      if (!cancelled) setLastBackupAt(stamp)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  async function runAction(action: () => Promise<void>) {
    setBusy(true)
    setMessage(null)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось выполнить действие.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      id="progress-backup"
      className="home-section backup-section"
      aria-labelledby="backup-heading"
    >
      <h2 id="backup-heading">Сохранение прогресса</h2>
      <p className="backup-lead">
        Прогресс хранится в IndexedDB на этом устройстве. Сделайте личную JSON-копию,
        чтобы перенести данные на другой браузер или восстановить после очистки сайта.
        Облачных аккаунтов нет.
      </p>

      <div className="backup-panel">
        <div className="backup-meta">
          <span className="backup-label">Последняя резервная копия</span>
          <strong>{formatBackupTime(lastBackupAt)}</strong>
          <span className="backup-note">время по Москве (Europe/Moscow)</span>
        </div>

        <div className="backup-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() =>
              runAction(async () => {
                const backup = await backupProgressNow()
                setLastBackupAt(backup.exportedAt)
                setMessage(
                  `Скачан файл с ${backup.progress.length} записями. Время копии обновлено.`,
                )
              })
            }
          >
            Сохранить копию сейчас
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={() =>
              runAction(async () => {
                const backup = await exportProgressToFile()
                setMessage(`Экспортировано ${backup.progress.length} записей в JSON.`)
              })
            }
          >
            Экспорт JSON
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >
            Импорт JSON…
          </button>
          <input
            id={fileInputId}
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (!file) return
              const confirmText =
                importMode === 'replace'
                  ? 'Заменить весь текущий прогресс данными из файла? Текущие записи будут удалены.'
                  : 'Объединить прогресс из файла с текущим? При совпадении символов данные сольются.'
              if (!window.confirm(confirmText)) return
              runAction(async () => {
                const backup = await readBackupFile(file)
                const summary = await importProgressFromBackup(backup, importMode)
                const stamp = await getLastBackupAt()
                setLastBackupAt(stamp)
                setMessage(
                  importMode === 'replace'
                    ? `Прогресс заменён: загружено ${summary.written} записей.`
                    : `Объединено: обновлено ${summary.written} из ${summary.imported} записей файла.`,
                )
                onChanged?.()
              })
            }}
          />
        </div>

        <fieldset className="backup-mode" disabled={busy}>
          <legend>При импорте</legend>
          <label className="backup-radio">
            <input
              type="radio"
              name="import-mode"
              value="merge"
              checked={importMode === 'merge'}
              onChange={() => setImportMode('merge')}
            />
            <span>
              <strong>Объединить</strong>
              <em>оставить лучшее из текущего и файла</em>
            </span>
          </label>
          <label className="backup-radio">
            <input
              type="radio"
              name="import-mode"
              value="replace"
              checked={importMode === 'replace'}
              onChange={() => setImportMode('replace')}
            />
            <span>
              <strong>Заменить</strong>
              <em>удалить текущий прогресс и загрузить файл</em>
            </span>
          </label>
        </fieldset>

        {message && (
          <p className="backup-feedback ok" role="status">
            {message}
          </p>
        )}
        {error && (
          <p className="backup-feedback err" role="alert">
            {error}
          </p>
        )}
      </div>
    </section>
  )
}
