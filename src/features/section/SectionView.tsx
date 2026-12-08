/**
 * Section view: a vertical cut at right angles to one road edge, drawn like an architect's section.
 * It shows the allowed space, the design floor by floor, the setbacks and the height rules.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSolved } from '../../state/solver'
import { useStore } from '../../state/store'
import { LARGE } from '../../rules/yor9'
import { centroid } from '../../geometry/measure'
import type { Floor, Pt } from '../../rules/types'
import { cutFloors, makeCut, pointAt, spansOf, type Cut, type CutFloor } from './sectionGeometry'

// The plan sits at the top left, so the drawing starts below it. The rows of dimensions need the bottom.
const PAD = { left: 56, right: 190, top: 170, bottom: 130 }
const fmt = (m: number) => `${Math.round(m * 10) / 10} m`

/** Size of an element, kept up to date. */
function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, size] as const
}

/** Middle of the largest part of the lowest usable floor: the default place of the cut. */
function middleOf(floors: Floor[]): Pt | undefined {
  const floor = floors.find((f) => !f.parking) ?? floors[0]
  const part = floor?.polys.reduce<Floor['polys'][number] | null>((a, b) => (!a || b.outer.length > a.outer.length ? b : a), null)
  return part ? centroid(part.outer) : undefined
}

/** A dimension line with ticks and a label. Horizontal when y1 === y2. */
function Dim({ x1, y1, x2, y2, label, anchor: wanted = 'middle' }: { x1: number; y1: number; x2: number; y2: number; label: string; anchor?: 'start' | 'middle' | 'end' }) {
  const across = y1 === y2
  // Only a short line moves its label to the side. A long line has room under it.
  const anchor = Math.abs(x2 - x1) > 110 ? 'middle' : wanted
  return (
    <g className="sec-dim">
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      {across ? (
        <>
          <line x1={x1} y1={y1 - 5} x2={x1} y2={y1 + 5} />
          <line x1={x2} y1={y2 - 5} x2={x2} y2={y2 + 5} />
          {/* A short dimension puts its label beside the line, so that labels do not overlap. */}
          {anchor === 'middle' && <text x={(x1 + x2) / 2} y={y1 + 15} textAnchor="middle">{label}</text>}
          {anchor === 'start' && <text x={x2 + 6} y={y1 + 4}>{label}</text>}
          {anchor === 'end' && <text x={x1 - 6} y={y1 + 4} textAnchor="end">{label}</text>}
        </>
      ) : (
        <>
          <line x1={x1 - 5} y1={y1} x2={x1 + 5} y2={y1} />
          <line x1={x2 - 5} y1={y2} x2={x2 + 5} y2={y2} />
          <text x={x1 + 8} y={(y1 + y2) / 2 + 4}>{label}</text>
        </>
      )}
    </g>
  )
}

export function SectionView() {
  const { result, ring, roads } = useSolved()
  const design = useStore((s) => s.design)
  const type = useStore((s) => s.type)
  const [box, size] = useSize<HTMLDivElement>()
  const [edge, setEdge] = useState<number | null>(null)
  const [t, setT] = useState<number | null>(null)

  const solved = result?.ok ? result : null
  const selected = solved?.designs.find((d) => d.id === design) ?? null
  const large = selected ? (selected.floors.length ? selected.large : design === 'tower') : false
  const envelope = solved ? (large && solved.envelopes.large ? solved.envelopes.large : solved.envelopes.low) : null
  // Default: the widest road. A road that the user removed falls back to it.
  const widest = roads.length ? roads.reduce((a, b) => (b.width > a.width ? b : a)) : null
  const road = roads.find((r) => r.edge === edge) ?? widest

  const data = useMemo(() => {
    if (!ring || !road || !envelope) return null
    const cut = makeCut(ring, road.edge, t ?? undefined, t === null ? middleOf(selected?.floors ?? []) : undefined)
    const plot = spansOf([ring], cut)
    const space = cutFloors(envelope.floors, cut).filter((f) => f.spans.length)
    const floors = cutFloors(selected?.floors ?? [], cut).filter((f) => f.spans.length)
    return { cut, plot, space, floors }
  }, [ring, road, envelope, selected, t])

  if (!ring || !solved) return <div className="section-view"><p className="section-empty">Draw a plot to see a section through it.</p></div>
  if (!road || !data) return <div className="section-view"><p className="section-empty">Mark a road edge. The section cuts at right angles to a road.</p></div>

  const { cut, plot, space, floors } = data
  const roadNo = roads.findIndex((r) => r.edge === road.edge) + 1
  const plotStart = Math.min(...plot.map((s) => s[0]))
  const plotEnd = Math.max(...plot.map((s) => s[1]))
  const spaceTop = Math.max(0, ...space.map((f) => f.top))
  const designTop = Math.max(0, ...floors.map((f) => f.top))
  const slopeAt = (u: number) => 2 * (u + road.width) // BMA cl. 49: height from the road
  const uMin = -road.width - 3
  const uMax = plotEnd + 4
  // Room above the highest line for the road rule label.
  const hMax = Math.max(spaceTop, designTop, large ? 0 : LARGE.height, 12) * 1.12 + 3

  const W = size.w, H = size.h
  const s = Math.max(0.1, Math.min((W - PAD.left - PAD.right) / (uMax - uMin), (H - PAD.top - PAD.bottom) / hMax))
  const left = PAD.left + (W - PAD.left - PAD.right - (uMax - uMin) * s) / 2
  // Centre the drawing in the free height.
  const ground = PAD.top + Math.max(0, (H - PAD.top - PAD.bottom - hMax * s) / 2) + hMax * s
  const X = (u: number) => left + (u - uMin) * s
  const Y = (h: number) => ground - h * s

  // Setbacks of the allowed space at ground level, from the road edge and from the back of the plot.
  const base = space[0]?.spans ?? []
  const front = base.length ? base[0][0] : null
  const back = base.length ? plotEnd - base[base.length - 1][1] : null
  const slopeEnd = Math.min(plotEnd, hMax / 2 - road.width)
  const lastDesign = floors[floors.length - 1]
  const designRight = lastDesign ? Math.max(...floors.flatMap((f) => f.spans.map((sp) => sp[1]))) : 0

  // Labels for floor levels, at least 13 px apart.
  const levels: CutFloor[] = []
  for (const f of floors) if (!levels.length || Y(levels[levels.length - 1].top) - Y(f.top) >= 13) levels.push(f)

  const colour = (f: CutFloor) => (f.parking ? 'var(--parking)' : type === 'condo' ? 'var(--floor)' : 'var(--office)')
  const singleOutline = space.every((f) => f.spans.length === 1)
  const outline = singleOutline && space.length
    ? [
        `M ${X(space[0].spans[0][0])} ${Y(0)}`,
        ...space.flatMap((f) => [`L ${X(f.spans[0][0])} ${Y(f.bottom)}`, `L ${X(f.spans[0][0])} ${Y(f.top)}`]),
        ...[...space].reverse().flatMap((f) => [`L ${X(f.spans[0][1])} ${Y(f.top)}`, `L ${X(f.spans[0][1])} ${Y(f.bottom)}`]),
        'Z',
      ].join(' ')
    : null

  return (
    <div className="section-view">
      <div className="section-tools" role="group" aria-label="Section cut">
        <span className="section-tools-label">Cut across</span>
        {roads.map((r, i) => (
          <button key={r.edge} aria-pressed={r.edge === road.edge} onClick={() => { setEdge(r.edge); setT(null) }}>Road {i + 1} · {r.width} m</button>
        ))}
        <label className="section-slider">
          <span>Move the cut</span>
          <input type="range" min={0} max={1} step={0.01} aria-label="Position of the cut along the road"
            value={t ?? (cut.at - cut.range[0]) / Math.max(0.01, cut.range[1] - cut.range[0])}
            onChange={(e) => setT(Number(e.target.value))} />
        </label>
        {t !== null && floors.length === 0 && selected?.floors.length ? <span className="section-miss">The cut misses the building.</span> : null}
        {t !== null && <button className="ghost" onClick={() => setT(null)}>Through the building</button>}
      </div>

      <div className="section-canvas" ref={box}>
        {W > 0 && (
          <svg width={W} height={H} role="img" aria-label={`Section across road ${roadNo}: allowed space ${fmt(spaceTop)} high, design ${fmt(designTop)} high`}>
            <defs>
              <pattern id="sec-earth" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="8" stroke="#c9c2b6" strokeWidth="2" />
              </pattern>
            </defs>

            {/* Ground, road and plot */}
            <rect x={X(uMin)} y={ground} width={(uMax - uMin) * s} height={16} fill="url(#sec-earth)" />
            <line x1={X(uMin)} y1={ground} x2={X(uMax)} y2={ground} className="sec-ground" />
            <rect x={X(-road.width)} y={ground - 3} width={road.width * s} height={4} fill="#7d7a76" />
            {plot.map(([a, b]) => <line key={a} x1={X(a)} y1={ground} x2={X(b)} y2={ground} className="sec-plot" />)}

            {/* Allowed space */}
            {space.flatMap((f) => f.spans.map(([a, b]) => (
              <rect key={`${f.index}-${a}`} x={X(a)} y={Y(f.top)} width={(b - a) * s} height={(f.top - f.bottom) * s} className="sec-space" />
            )))}
            {outline ? <path d={outline} className="sec-space-edge" /> : space.flatMap((f) => f.spans.map(([a, b]) => (
              <rect key={`e${f.index}-${a}`} x={X(a)} y={Y(f.top)} width={(b - a) * s} height={(f.top - f.bottom) * s} className="sec-space-edge" />
            )))}

            {/* Height rules */}
            {slopeEnd > 0 && (
              <g className="sec-rule">
                <line x1={X(-road.width)} y1={Y(0)} x2={X(slopeEnd)} y2={Y(slopeAt(slopeEnd))} />
                {/* A fixed place at the top left, clear of the floors and of the 23 m label. */}
                <text x={X(uMin)} y={Y(hMax) - 4}>Road rule (BMA cl. 49): height ≤ 2 × distance to the far side of the road</text>
              </g>
            )}
            {!large && (
              <g className="sec-rule limit">
                <line x1={X(uMin)} y1={Y(LARGE.height)} x2={X(uMax)} y2={Y(LARGE.height)} />
                <text x={X(uMax)} y={Y(LARGE.height) - 6} textAnchor="end">23 m: limit for a building that is not high-rise</text>
              </g>
            )}

            {/* Design */}
            {floors.flatMap((f) => f.spans.map(([a, b]) => (
              <rect key={`d${f.index}-${a}`} x={X(a)} y={Y(f.top)} width={(b - a) * s} height={(f.top - f.bottom) * s} fill={colour(f)} className="sec-floor" />
            )))}

            {/* Floor levels and height */}
            {levels.map((f) => (
              <g key={`l${f.index}`} className="sec-level">
                <line x1={X(designRight) + 4} y1={Y(f.top)} x2={X(designRight) + 12} y2={Y(f.top)} />
                <text x={X(designRight) + 15} y={Y(f.top) + 4}>{f.parking ? 'P' : 'F'}{f.index} · +{fmt(f.top)}</text>
              </g>
            ))}
            {lastDesign && (() => {
              // Right of the plot and right of the floor labels.
              const x = Math.max(X(uMax) + 18, X(designRight) + 105)
              return <Dim x1={x} y1={Y(0)} x2={x} y2={Y(designTop)} label={`Height ${fmt(designTop)}`} />
            })()}

            {/* Setbacks and the road, under the ground */}
            {/* Three rows: the setbacks, the road, the plot depth. */}
            {front !== null && front > 0.05 && <Dim x1={X(0)} y1={ground + 30} x2={X(front)} y2={ground + 30} label={`Setback ${fmt(front)}`} anchor="start" />}
            {back !== null && back > 0.05 && <Dim x1={X(plotEnd - back)} y1={ground + 30} x2={X(plotEnd)} y2={ground + 30} label={`Setback ${fmt(back)}`} anchor="end" />}
            <Dim x1={X(-road.width)} y1={ground + 58} x2={X(0)} y2={ground + 58} label={`Road ${roadNo} · ${fmt(road.width)}`} />
            <Dim x1={X(plotStart)} y1={ground + 86} x2={X(plotEnd)} y2={ground + 86} label={`Plot on this cut ${fmt(plot.reduce((sum, [a, b]) => sum + b - a, 0))}`} />

            {/* Scale */}
            <g className="sec-scale" transform={`translate(${X(uMin)}, ${ground + 118})`}>
              <line x1={0} y1={0} x2={10 * s} y2={0} />
              <line x1={0} y1={-4} x2={0} y2={4} />
              <line x1={10 * s} y1={-4} x2={10 * s} y2={4} />
              <text x={10 * s + 6} y={4}>10 m</text>
            </g>
          </svg>
        )}
        <KeyPlan ring={ring} edge={road.edge} cut={cut} floors={selected?.floors ?? []} />
      </div>

      <div className="section-key" aria-label="Key">
        <span><i style={{ background: type === 'condo' ? 'var(--floor)' : 'var(--office)' }} />{type === 'condo' ? 'Condo' : 'Office'} floors</span>
        <span><i style={{ background: 'var(--parking)' }} />Parking</span>
        <span><i className="space" />Allowed space</span>
        <span><i className="rule" />Height rule</span>
        <span><i style={{ background: '#22a05a' }} />Plot</span>
      </div>
    </div>
  )
}

/** Small plan that shows where the cut is, with the road edge in orange. */
function KeyPlan({ ring, edge, cut, floors }: { ring: Pt[]; edge: number; cut: Cut; floors: Floor[] }) {
  const xs = ring.map((p) => p.x), ys = ring.map((p) => p.y)
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const size = 132, pad = 14
  const k = (size - pad * 2) / Math.max(x1 - x0, y1 - y0, 1)
  // Centre the plot in the square. Plan y points up, screen y points down.
  const dx = (size - pad * 2 - (x1 - x0) * k) / 2, dy = (size - pad * 2 - (y1 - y0) * k) / 2
  const at = (p: Pt) => [pad + dx + (p.x - x0) * k, pad + dy + (y1 - p.y) * k] as const
  const points = (r: Pt[]) => r.map((p) => at(p).join(',')).join(' ')
  const reach = Math.hypot(x1 - x0, y1 - y0)
  const [ax, ay] = at(pointAt(cut, -reach * 0.15)), [bx, by] = at(pointAt(cut, reach * 1.1))
  const [ex1, ey1] = at(ring[edge]), [ex2, ey2] = at(ring[(edge + 1) % ring.length])
  return (
    <svg className="section-plan" width={size} height={size + 14} aria-label="Plan: the red line shows where the section cuts">
      <polygon points={points(ring)} className="plan-plot" />
      {floors[0]?.polys.map((p, i) => <polygon key={i} points={points(p.outer)} className="plan-building" />)}
      <line x1={ex1} y1={ey1} x2={ex2} y2={ey2} className="plan-road" />
      <line x1={ax} y1={ay} x2={bx} y2={by} className="plan-cut" />
      <text x={size / 2} y={size + 10} textAnchor="middle">Plan · cut in red</text>
    </svg>
  )
}
