import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { StrokeData } from '@/features/kanji/types'
import { KANJI_VIEWBOX } from '@/features/kanji/types'

interface StrokeAnimatorProps {
  strokes: StrokeData[]
  size?: number
  autoPlay?: boolean
  showNumbers?: boolean
}

export function StrokeAnimator({
  strokes,
  size = 320,
  autoPlay = true,
  showNumbers = true,
}: StrokeAnimatorProps) {
  const [playing, setPlaying] = useState(autoPlay)
  const [strokeIndex, setStrokeIndex] = useState(0)
  const [progress, setProgress] = useState(0)
  const [showAll, setShowAll] = useState(false)
  const [lengths, setLengths] = useState<number[]>(() => strokes.map((s) => Math.max(s.length, 1)))
  const pathRefs = useRef<(SVGPathElement | null)[]>([])

  useLayoutEffect(() => {
    const measured = strokes.map((s, i) => {
      const el = pathRefs.current[i]
      const len = el?.getTotalLength()
      return Math.max(len && Number.isFinite(len) ? len : s.length, 1)
    })
    setLengths(measured)
  }, [strokes])

  useEffect(() => {
    if (!playing || showAll) return
    let raf = 0
    let last = performance.now()
    const speed = 55

    const tick = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      setProgress((prev) => {
        const next = prev + speed * dt
        const len = lengths[strokeIndex] ?? 1
        if (next >= len) {
          if (strokeIndex >= strokes.length - 1) {
            setPlaying(false)
            setShowAll(true)
            return len
          }
          setStrokeIndex((i) => i + 1)
          return 0
        }
        return next
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, showAll, strokeIndex, strokes.length, lengths])

  const replay = () => {
    setShowAll(false)
    setStrokeIndex(0)
    setProgress(0)
    setPlaying(true)
  }

  const stepPrev = () => {
    setPlaying(false)
    setShowAll(false)
    setStrokeIndex((i) => {
      const next = Math.max(0, i - 1)
      setProgress(lengths[next] ?? 0)
      return next
    })
  }

  const stepNext = () => {
    setPlaying(false)
    setShowAll(false)
    setStrokeIndex((i) => {
      if (i >= strokes.length - 1) {
        setShowAll(true)
        return i
      }
      const next = i + 1
      setProgress(0)
      return next
    })
  }

  return (
    <div className="animator">
      <div className="drawing-shell animator-frame" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${KANJI_VIEWBOX} ${KANJI_VIEWBOX}`}
          className="drawing-surface"
        >
          <rect x={0} y={0} width={KANJI_VIEWBOX} height={KANJI_VIEWBOX} className="drawing-paper" />
          <line x1={KANJI_VIEWBOX / 2} y1={0} x2={KANJI_VIEWBOX / 2} y2={KANJI_VIEWBOX} className="guide-line" />
          <line x1={0} y1={KANJI_VIEWBOX / 2} x2={KANJI_VIEWBOX} y2={KANJI_VIEWBOX / 2} className="guide-line" />

          {strokes.map((s, i) => {
            const len = lengths[i] ?? Math.max(s.length, 1)
            let dashOffset = len
            let opacity = 0.18
            let stroke = 'var(--ink-soft)'

            if (showAll || i < strokeIndex) {
              dashOffset = 0
              opacity = 1
              stroke = 'var(--ink)'
            } else if (i === strokeIndex) {
              dashOffset = Math.max(0, len - progress)
              opacity = 1
              stroke = 'var(--accent)'
            }

            return (
              <path
                key={i}
                ref={(el) => {
                  pathRefs.current[i] = el
                }}
                d={s.path}
                fill="none"
                stroke={stroke}
                strokeWidth={i === strokeIndex && !showAll ? 4.4 : 3.6}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={len}
                strokeDashoffset={dashOffset}
                opacity={opacity}
              />
            )
          })}

          {showNumbers &&
            strokes.map((s, i) => (
              <text
                key={`n-${i}`}
                x={s.startPoint.x - 3}
                y={s.startPoint.y - 3}
                className="stroke-number"
                fontSize={7}
                opacity={showAll || i <= strokeIndex ? 1 : 0.35}
              >
                {i + 1}
              </text>
            ))}
        </svg>
      </div>

      <div className="animator-controls">
        <button type="button" className="btn btn-secondary" onClick={() => setPlaying((p) => !p)}>
          {playing ? 'Пауза' : 'Воспроизвести'}
        </button>
        <button type="button" className="btn btn-secondary" onClick={replay}>
          Повторить
        </button>
        <button type="button" className="btn btn-ghost" onClick={stepPrev}>
          ← Черта
        </button>
        <button type="button" className="btn btn-ghost" onClick={stepNext}>
          Черта →
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            setShowAll(true)
            setPlaying(false)
          }}
        >
          Весь символ
        </button>
      </div>
      <p className="animator-status">
        Черта {Math.min(strokeIndex + 1, strokes.length)} из {strokes.length}
      </p>
    </div>
  )
}
