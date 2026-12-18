/**
 * Find open ground of a given size next to a public road.
 * The map data has no plot lines, owners or sale status, and it misses some buildings.
 * A match is a place to look at, not a legal plot.
 */
import { toLngLat, toLocal } from '../geometry/project'
import { dist } from '../geometry/measure'
import type { LngLat, Pt } from '../rules/types'
import type { OpenGround, RoadLine } from './openGround'
import { CLASS_NAME, CLASS_WIDTH } from './roadGuess'

export type FindInput = {
  /** Search near this place. null = all ย.9 areas. */
  near: LngLat | null
  /** m² */
  size: number
  /** m, 0 = any public road */
  minRoad: number
}
export type Match = {
  ring: LngLat[]
  size: number
  road: { kind: string; label: string; width: number; name: string | null }
  /** Distance from the search place, m. null for a search of all areas. */
  away: number | null
}
export type Found = { matches: Match[]; /** The list stopped at the maximum. */ more: boolean }

export const NEAR_RADIUS = 2000 // m
export const MAX_MATCHES = 60
const GAP = 1 // m between the plot and the edge of the road
const STEP = 4 // m between two tries along a road
/** Depth divided by frontage, best shape first. Plots in Bangkok are often deeper than wide. */
const SHAPES = [1.4, 1, 2, 0.7, 3]
/** Distance between the middles of two matches, as a multiple of the plot side. */
const APART = 1.5

type Try = { corners: Pt[]; middle: Pt; road: RoadLine; shape: number; away: number }

export function findPlots({ near, size, minRoad }: FindInput, ground: OpenGround): Found {
  const centre = near && toLocal(ground.frame, near)
  const free = (o: Pt, u: Pt, v: Pt, w: number, d: number) => {
    const across = Math.ceil(w / ground.cell), deep = Math.ceil(d / ground.cell)
    for (let j = 0; j <= deep; j++)
      for (let i = 0; i <= across; i++) {
        const a = (w * i) / across, b = (d * j) / deep
        if (!ground.isFree(o.x + u.x * a + v.x * b, o.y + u.y * a + v.y * b)) return false
      }
    return true
  }

  const tries: Try[] = []
  for (const road of ground.roads) {
    const { a, b } = road
    const width = CLASS_WIDTH[road.kind]
    if (width < minRoad) continue
    if (centre && dist(a, centre) > NEAR_RADIUS + dist(a, b) + Math.sqrt(size) * 2) continue
    const length = dist(a, b)
    const u = { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
    for (let s = 0; s < length; s += STEP)
      for (const side of [1, -1]) {
        const v = { x: -u.y * side, y: u.x * side }
        const off = width / 2 + GAP
        // The middle of the road side must be free for every shape.
        if (!ground.isFree(a.x + u.x * s + v.x * off, a.y + u.y * s + v.y * off)) continue
        for (const [shape, ratio] of SHAPES.entries()) {
          const w = Math.sqrt(size / ratio), d = size / w
          const at = (x: number, y: number): Pt => ({ x: a.x + u.x * (s - w / 2 + x) + v.x * (off + y), y: a.y + u.y * (s - w / 2 + x) + v.y * (off + y) })
          const middle = at(w / 2, d / 2)
          const away = centre ? dist(middle, centre) : 0
          if ((centre && away > NEAR_RADIUS) || !free(at(0, 0), u, v, w, d)) continue
          tries.push({ corners: [at(0, 0), at(w, 0), at(w, d), at(0, d)], middle, road, shape, away })
          break
        }
      }
  }
  // Near a place: the nearest first. In all areas: the widest road first, because it permits a larger building.
  tries.sort((p, q) => p.away - q.away || CLASS_WIDTH[q.road.kind] - CLASS_WIDTH[p.road.kind] || p.shape - q.shape)
  const kept: Try[] = []
  const apart = Math.sqrt(size) * APART
  let more = false
  for (const t of tries) {
    if (kept.some((k) => dist(k.middle, t.middle) < apart)) continue
    if (kept.length === MAX_MATCHES) {
      more = true
      break
    }
    kept.push(t)
  }
  return {
    more,
    matches: kept.map((t) => ({
      ring: t.corners.map((p) => toLngLat(ground.frame, p)),
      size,
      road: { kind: t.road.kind, label: CLASS_NAME[t.road.kind], width: CLASS_WIDTH[t.road.kind], name: t.road.name },
      away: centre ? t.away : null,
    })),
  }
}

export type SizeUnit = 'm2' | 'sqft' | 'wah'
/** m² in one unit. One square wah is 4 m² by law. */
export const UNIT_M2: Record<SizeUnit, number> = { m2: 1, sqft: 0.09290304, wah: 4 }
/** A smaller place is a gap between two houses, and the data is too coarse for it. */
export const MIN_SIZE = 200 // m²
export const MAX_SIZE = 10_000 // m²
