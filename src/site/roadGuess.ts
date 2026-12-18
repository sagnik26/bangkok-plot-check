/**
 * Guess which plot edges face a public road, from the map data (OpenStreetMap).
 * A guess only: the user must check each edge and width.
 */
import { makeFrame, toLocal } from '../geometry/project'
import { pointInRing, signedArea } from '../geometry/measure'
import type { LngLat, Pt, RoadEdge } from '../rules/types'
import type { Surroundings } from './surroundings'

/** Typical full width in Bangkok for each map road class. Assumptions, not survey data. */
export const CLASS_WIDTH: Record<string, number> = {
  motorway: 30, trunk: 24, primary: 20, secondary: 16, tertiary: 12, minor: 8, service: 6, track: 4,
}
export const CLASS_NAME: Record<string, string> = {
  motorway: 'motorway', trunk: 'main road', primary: 'main road', secondary: 'secondary road',
  tertiary: 'local road', minor: 'small road (soi)', service: 'service lane', track: 'track',
}


/** Often private: not a public road. */
export const NOT_GUESSED = new Set(['service', 'track'])
const MAX_GAP = 20 // m from the plot edge to the road centre line
const MIN_EDGE = 4 // m; shorter edges are not checked
const SAMPLES = [0.15, 0.32, 0.5, 0.68, 0.85]
const MIN_HITS = 3
const PARALLEL = Math.sin((35 * Math.PI) / 180)

type Seg = { a: Pt; b: Pt; kind: string }

export function guessRoads(plot: LngLat[], data: Surroundings): RoadEdge[] {
  const frame = makeFrame(plot)
  const ring = plot.map((p) => toLocal(frame, p))
  const ccw = signedArea(ring) > 0
  const reach = Math.max(...ring.map((p) => Math.hypot(p.x, p.y))) + MAX_GAP + 5

  const segs: Seg[] = []
  for (const road of data.roads) {
    // Service lanes and tracks are often private. The law needs a public road.
    if (!(road.kind in CLASS_WIDTH) || NOT_GUESSED.has(road.kind)) continue
    const pts = road.line.map((p) => toLocal(frame, p))
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1]
      if (Math.min(Math.hypot(a.x, a.y), Math.hypot(b.x, b.y)) > reach + Math.hypot(b.x - a.x, b.y - a.y)) continue
      segs.push({ a, b, kind: road.kind })
    }
  }
  // Buildings between the plot and a road line mean that the plot does not face it.
  const blocks = data.buildings
    .map((b) => b.rings[0].map((p) => toLocal(frame, p)))
    .filter((r) => r.some((p) => Math.hypot(p.x, p.y) < reach))
    .map((r) => ({ r, minX: Math.min(...r.map((p) => p.x)), maxX: Math.max(...r.map((p) => p.x)), minY: Math.min(...r.map((p) => p.y)), maxY: Math.max(...r.map((p) => p.y)) }))
  const blocked = (p: Pt) =>
    !pointInRing(p, ring) &&
    blocks.some((b) => p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY && pointInRing(p, b.r))

  const out: RoadEdge[] = []
  for (let e = 0; e < ring.length; e++) {
    const p = ring[e], q = ring[(e + 1) % ring.length]
    const len = Math.hypot(q.x - p.x, q.y - p.y)
    if (len < MIN_EDGE) continue
    const d = { x: (q.x - p.x) / len, y: (q.y - p.y) / len }
    const n = ccw ? { x: d.y, y: -d.x } : { x: -d.y, y: d.x }

    const kinds: string[] = []
    for (const t of SAMPLES) {
      const s = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }
      let best: { gap: number; kind: string } | null = null
      for (const g of segs) {
        const gx = g.b.x - g.a.x, gy = g.b.y - g.a.y
        const gl = Math.hypot(gx, gy)
        if (gl < 0.5 || Math.abs(gx * d.y - gy * d.x) / gl > PARALLEL) continue
        // Where the outward line from s meets the road line.
        const den = n.x * gy - n.y * gx
        if (Math.abs(den) < 1e-9) continue
        const ax = g.a.x - s.x, ay = g.a.y - s.y
        const gap = (ax * gy - ay * gx) / den
        const u = (ax * n.y - ay * n.x) / den
        if (gap < -1 || gap > MAX_GAP || u < -0.02 || u > 1.02) continue
        if (best && gap >= best.gap) continue
        best = { gap, kind: g.kind }
      }
      if (!best) continue
      let clear = true
      for (let k = 1.5; k < best.gap - 1; k += 1.5)
        if (blocked({ x: s.x + n.x * k, y: s.y + n.y * k })) { clear = false; break }
      if (clear) kinds.push(best.kind)
    }
    if (kinds.length < MIN_HITS) continue
    // The most common class; on a tie, the wider road.
    const count = (k: string) => kinds.filter((x) => x === k).length
    const kind = kinds.reduce((w, k) => (count(k) > count(w) || (count(k) === count(w) && CLASS_WIDTH[k] > CLASS_WIDTH[w]) ? k : w))
    out.push({ edge: e, width: CLASS_WIDTH[kind], guess: CLASS_NAME[kind] })
  }
  return out
}
