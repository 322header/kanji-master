import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import './MeowthNav.css'

const STORAGE_DOCKED = 'kanji-meowth-nav-docked'
const STORAGE_SIDE = 'kanji-meowth-nav-side'

type Side = 'left' | 'right'

const NAV_ITEMS: { to: string; hash?: string; label: string }[] = [
  { to: '/', label: 'Домой' },
  { to: '/catalog/N5', label: 'N5' },
  { to: '/catalog/N4', label: 'N4' },
  { to: '/recall', label: 'По значению' },
  { to: '/napisanie', label: 'Написание' },
  { to: '/rofl', label: 'Rofl' },
  { to: '/', hash: 'progress-backup', label: 'Прогресс' },
]

function readDocked(): boolean {
  try {
    return localStorage.getItem(STORAGE_DOCKED) === '1'
  } catch {
    return false
  }
}

function readSide(): Side {
  try {
    return localStorage.getItem(STORAGE_SIDE) === 'left' ? 'left' : 'right'
  } catch {
    return 'right'
  }
}

/**
 * Global floating Meowth nav — photo cutout FAB + RU menu.
 * Dockable to the edge so practice/drawing stays free.
 */
export function MeowthNav() {
  const location = useLocation()
  const menuId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [docked, setDocked] = useState(readDocked)
  const [side] = useState<Side>(readSide)

  // Close menu on route change
  useEffect(() => {
    setOpen(false)
  }, [location.pathname, location.hash])

  // Persist prefs
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DOCKED, docked ? '1' : '0')
      localStorage.setItem(STORAGE_SIDE, side)
    } catch {
      /* private mode */
    }
  }, [docked, side])

  // Outside click / Escape
  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => {
      const root = rootRef.current
      if (root && !root.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const toggleOpen = () => {
    if (docked) {
      setDocked(false)
      setOpen(true)
      return
    }
    setOpen((v) => !v)
  }

  const dockAway = () => {
    setOpen(false)
    setDocked(true)
  }

  return (
    <div
      ref={rootRef}
      className={`meowth-nav ${docked ? 'is-docked' : ''} ${open ? 'is-open' : ''}`}
      data-side={side}
    >
      {open && (
        <nav className="meowth-nav-menu" id={menuId} aria-label="Навигация">
          <ul>
            {NAV_ITEMS.map((item) => (
              <li key={`${item.to}:${item.hash ?? ''}:${item.label}`}>
                <Link
                  to={item.hash ? { pathname: item.to, hash: item.hash } : item.to}
                  onClick={() => setOpen(false)}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="meowth-nav-tools">
            <button type="button" className="meowth-nav-tool" onClick={dockAway}>
              Спрятать
            </button>
          </div>
        </nav>
      )}

      <button
        type="button"
        className="meowth-nav-fab"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={docked ? 'Показать меню навигации' : open ? 'Закрыть меню' : 'Открыть меню навигации'}
        onClick={toggleOpen}
      >
        <img src="/meowth-nav.png" alt="" draggable={false} width={72} height={64} />
      </button>

      {docked && (
        <button
          type="button"
          className="meowth-nav-peek"
          aria-label="Развернуть котика-меню"
          onClick={() => {
            setDocked(false)
            setOpen(true)
          }}
        >
          {/* Pre-rotated 90°: ears point into the page (CCW on right / CW on left) */}
          <img
            className="meowth-nav-peek-img"
            src={side === 'right' ? '/meowth-peek-right.png?v=5' : '/meowth-peek-left.png?v=5'}
            alt=""
            draggable={false}
            width={61}
            height={96}
          />
        </button>
      )}
    </div>
  )
}
