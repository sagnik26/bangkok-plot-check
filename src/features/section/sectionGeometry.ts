/**
 * A vertical cut through the plot, the allowed space and the design, like an architect's section.
 * The cut is a line at right angles to one road edge. u is the distance from that road edge into
 * the plot, in metres. Heights stay as they are.
 */
import type { Floor, Poly, Pt, Ring } from '../../rules/types'

export type Span = [number, number]
/** One floor cut by the line: its pieces along u, from bottom to top. */
export type CutFloor = { index: number; bottom: number; top: number; parking: boolean; spans: Span[] }

export type Cut = {
  /** Road edge line: start point, unit vector along the edge, unit normal into the plot. */
  origin: Pt
  along: Pt
  inward: Pt
  /** Position of the cut along the edge, in metres from the edge start. */
  at: number
  /** Range of positions along the road edge: the cut always crosses the road. */
  range: Span
}

const dot = (a: Pt, b: Pt) => a.x * b.x + a.y * b.y
const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y })

/** True when the ring goes counter-clockwise. */
const counterClockwise = (r: Ring) => r.reduce((s, p, i) => s + p.x * r[(i + 1) % r.length].y - r[(i + 1) % r.length].x * p.y, 0) > 0

/**
 * The cut across road edge `edge`. `t` from 0 to 1 moves the cut along the edge, from end to end.
 * Without t, the cut passes through `through` (for example the middle of the building).
 */
export function makeCut(plot: Ring, edge: number, t?: number, through?: Pt): Cut {
  const a = plot[edge], b = plot[(edge + 1) % plot.length]
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const along = { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
  // The plot is on the left of a counter-clockwise edge.
  const inward = counterClockwise(plot) ? { x: -along.y, y: along.x } : { x: along.y, y: -along.x }
  // Keep the cut a little inside the ends of the edge, so that it does not run along a side edge.
  const range: Span = length > 1 ? [0.5, length - 0.5] : [length / 2, length / 2]
  const wanted = t !== undefined ? range[0] + t * (range[1] - range[0]) : through ? dot(sub(through, a), along) : (range[0] + range[1]) / 2
  return { origin: a, along, inward, at: Math.min(range[1], Math.max(range[0], wanted)), range }
}

/** The parts of the cut line inside the rings (even-odd, so holes cut out), as u spans. */
export function spansOf(rings: Ring[], cut: Cut): Span[] {
  const us: number[] = []
  for (const ring of rings) {
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length]
      const fp = dot(sub(p, cut.origin), cut.along) - cut.at
      const fq = dot(sub(q, cut.origin), cut.along) - cut.at
      if (fp > 0 === fq > 0) return
      const k = fp / (fp - fq)
      const hit = { x: p.x + k * (q.x - p.x), y: p.y + k * (q.y - p.y) }
      us.push(dot(sub(hit, cut.origin), cut.inward))
    })
  }
  us.sort((x, y) => x - y)
  const spans: Span[] = []
  for (let i = 0; i + 1 < us.length; i += 2) if (us[i + 1] - us[i] > 0.01) spans.push([us[i], us[i + 1]])
  return spans
}

const ringsOf = (polys: Poly[]) => polys.flatMap((p) => [p.outer, ...p.holes])

export const cutFloors = (floors: Floor[], cut: Cut): CutFloor[] =>
  floors.map((f) => ({ index: f.index, bottom: f.bottom, top: f.top, parking: f.parking, spans: spansOf(ringsOf(f.polys), cut) }))

/** A point on the cut line at distance u from the road edge, in plan. */
export const pointAt = (cut: Cut, u: number): Pt => ({
  x: cut.origin.x + cut.along.x * cut.at + cut.inward.x * u,
  y: cut.origin.y + cut.along.y * cut.at + cut.inward.y * u,
})
