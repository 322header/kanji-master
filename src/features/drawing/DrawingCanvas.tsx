import { useEffect, useRef, useState } from 'react'
import type { Point, StrokeData, UserStroke } from '@/features/kanji/types'
import { KANJI_VIEWBOX } from '@/features/kanji/types'

interface DrawingCanvasProps {
  size?: number
  strokes: StrokeData[]
  userStrokes: UserStroke[]
  currentStrokeIndex: number
  ghostOpacity?: number
  showGhost?: boolean
  showGuideStroke?: boolean
  showStartMarker?: boolean
  showDirectionArrow?: boolean
  showStrokeNumbers?: boolean
  locked?: boolean
  onStrokeComplete: (stroke: UserStroke) => void
  overlayStrokes?: { points: Point[]; color: string; width?: number }[]
}

function clientToLocal(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number,
): Point {
  const pt = svg.createSVGPoint()
  pt.x = clientX
  pt.y = clientY
  const ctm = svg.getScreenCTM()
  if (!ctm) return { x: 0, y: 0 }
  const local = pt.matrixTransform(ctm.inverse())
  return { x: local.x, y: local.y }
}

export function DrawingCanvas({
  size = 420,
  strokes,
  userStrokes,
  currentStrokeIndex,
  ghostOpacity = 0.22,
  showGhost = true,
  showGuideStroke = true,
  showStartMarker = true,
  showDirectionArrow = false,
  showStrokeNumbers = false,
  locked = false,
  onStrokeComplete,
  overlayStrokes = [],
}: DrawingCanvasProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const drawingRef = useRef(false)
  const pointsRef = useRef<Point[]>([])
  const [livePoints, setLivePoints] = useState<Point[]>([])

  useEffect(() => {
    // Reset live stroke when index changes
    pointsRef.current = []
    setLivePoints([])
    drawingRef.current = false
  }, [currentStrokeIndex, locked])

  const finishStroke = () => {
    if (!drawingRef.current) return
    drawingRef.current = false
    const pts = pointsRef.current
    pointsRef.current = []
    setLivePoints([])
    // Count single-point taps as attempts too (guided fail streak needs them).
    if (pts.length >= 1) {
      const points =
        pts.length === 1 ? [pts[0]!, { ...pts[0]! }] : pts.map((p) => ({ ...p }))
      onStrokeComplete({ points })
    }
  }

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (locked) return
    const svg = svgRef.current
    if (!svg) return
    e.preventDefault()
    try {
      svg.setPointerCapture(e.pointerId)
    } catch {
      // Synthetic / lost pointers — still allow the stroke.
    }
    drawingRef.current = true
    const p = clientToLocal(svg, e.clientX, e.clientY)
    pointsRef.current = [p]
    setLivePoints([p])
  }

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drawingRef.current || locked) return
    const svg = svgRef.current
    if (!svg) return
    e.preventDefault()
    const p = clientToLocal(svg, e.clientX, e.clientY)
    const last = pointsRef.current[pointsRef.current.length - 1]
    if (last && Math.hypot(last.x - p.x, last.y - p.y) < 0.4) return
    pointsRef.current.push(p)
    setLivePoints([...pointsRef.current])
  }

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drawingRef.current) return
    e.preventDefault()
    finishStroke()
  }

  const guide = strokes[currentStrokeIndex]
  const pressureWidth =
    typeof window !== 'undefined' ? undefined : undefined

  return (
    <div className="drawing-shell" style={{ width: size, height: size }}>
      <svg
        ref={svgRef}
        className="drawing-surface"
        width={size}
        height={size}
        viewBox={`0 0 ${KANJI_VIEWBOX} ${KANJI_VIEWBOX}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        style={{
          touchAction: 'none',
          width: '100%',
          height: '100%',
          display: 'block',
          cursor: locked ? 'default' : 'crosshair',
        }}
      >
        <rect
          x={0}
          y={0}
          width={KANJI_VIEWBOX}
          height={KANJI_VIEWBOX}
          className="drawing-paper"
        />
        {/* Guide grid like Japanese practice paper */}
        <line x1={KANJI_VIEWBOX / 2} y1={0} x2={KANJI_VIEWBOX / 2} y2={KANJI_VIEWBOX} className="guide-line" />
        <line x1={0} y1={KANJI_VIEWBOX / 2} x2={KANJI_VIEWBOX} y2={KANJI_VIEWBOX / 2} className="guide-line" />
        <line x1={0} y1={0} x2={KANJI_VIEWBOX} y2={KANJI_VIEWBOX} className="guide-diag" />
        <line x1={KANJI_VIEWBOX} y1={0} x2={0} y2={KANJI_VIEWBOX} className="guide-diag" />

        {showGhost &&
          strokes.map((s, i) => (
            <path
              key={`ghost-${i}`}
              d={s.path}
              fill="none"
              stroke="currentColor"
              strokeWidth={3.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="ghost-stroke"
              opacity={ghostOpacity}
            />
          ))}

        {showGuideStroke && guide && (
          <path
            d={guide.path}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={4}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.55}
          />
        )}

        {showStrokeNumbers &&
          strokes.map((s, i) => (
            <text
              key={`num-${i}`}
              x={s.startPoint.x - 4}
              y={s.startPoint.y - 4}
              className="stroke-number"
              fontSize={7}
            >
              {i + 1}
            </text>
          ))}

        {showStartMarker && guide && (
          <circle
            cx={guide.startPoint.x}
            cy={guide.startPoint.y}
            r={3.2}
            className="start-marker"
          />
        )}

        {showDirectionArrow && guide && guide.samples.length > 4 && (
          <polygon
            points={arrowHead(
              guide.samples[Math.floor(guide.samples.length * 0.7)]!,
              guide.samples[Math.floor(guide.samples.length * 0.85)]!,
            )}
            className="direction-arrow"
          />
        )}

        {userStrokes.map((s, i) => (
          <polyline
            key={`user-${i}`}
            points={s.points.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke="var(--ink)"
            strokeWidth={4.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}

        {livePoints.length > 1 && (
          <polyline
            points={livePoints.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke="var(--ink)"
            strokeWidth={4.2 + (pressureWidth ?? 0)}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {overlayStrokes.map((s, i) => (
          <polyline
            key={`overlay-${i}`}
            points={s.points.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke={s.color}
            strokeWidth={s.width ?? 2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.85}
          />
        ))}
      </svg>
    </div>
  )
}

function arrowHead(a: Point, b: Point): string {
  const angle = Math.atan2(b.y - a.y, b.x - a.x)
  const size = 4.5
  const p1 = b
  const p2 = {
    x: b.x - size * Math.cos(angle - 0.45),
    y: b.y - size * Math.sin(angle - 0.45),
  }
  const p3 = {
    x: b.x - size * Math.cos(angle + 0.45),
    y: b.y - size * Math.sin(angle + 0.45),
  }
  return `${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y}`
}
