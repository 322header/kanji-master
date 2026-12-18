import { Link } from 'react-router-dom'

const SIDE_LEFT = [
  {
    id: 'reels',
    src: '/rofl/scrolling-through-reels.gif',
    alt: 'Анимация скролла Reels — боковой экран отвлечения',
  },
  {
    id: 'ozon-grid',
    src: '/rofl/ozon-grid.png',
    alt: 'Сетка товаров Ozon — боковой экран отвлечения',
  },
] as const

// Content vs filenames:
// subway-side.gif (= hash 676f4e…gif) = GIF89a 248×450, 84 frames — real subway
// subway-surfers.gif = GIF89a 220×217, 120 frames — animated 2048 tile
const SIDE_RIGHT = [
  {
    id: 'subway-side',
    src: '/rofl/subway-side.gif',
    alt: 'Анимация Subway Surfers — боковой экран отвлечения',
  },
  {
    id: 'game-2048-side',
    src: '/rofl/subway-surfers.gif',
    alt: 'Анимированная доска 2048 — боковой экран отвлечения',
  },
  {
    id: 'ozon-jute',
    src: '/rofl/ozon-jute.png',
    alt: 'Карточка товара Ozon — боковой экран отвлечения',
  },
] as const

export function RoflPage() {
  return (
    <div className="rofl-layout">
      <aside className="rofl-sides rofl-sides-left" aria-hidden="true">
        {SIDE_LEFT.map((item) => (
          <div key={item.id} className="rofl-side-panel">
            <img
              src={item.src}
              alt={item.alt}
              loading={item.src.endsWith('.gif') ? 'eager' : 'lazy'}
              decoding="async"
              draggable={false}
            />
          </div>
        ))}
      </aside>

      <div className="app-shell rofl-page">
        <Link to="/" className="page-back rofl-back">
          ← домой (если совесть оживёт)
        </Link>

        <div className="rofl-stub">
          <img
            src="/rofl/kanji-stub.png"
            alt="Статичный скриншот экрана обучения кандзи (人 · Обучение) — без интерактива"
            loading="eager"
            draggable={false}
          />
        </div>
      </div>

      <aside className="rofl-sides rofl-sides-right" aria-hidden="true">
        {SIDE_RIGHT.map((item) => (
          <div key={item.id} className="rofl-side-panel">
            <img
              src={item.src}
              alt={item.alt}
              loading={item.src.endsWith('.gif') ? 'eager' : 'lazy'}
              decoding="async"
              draggable={false}
            />
          </div>
        ))}
      </aside>
    </div>
  )
}
