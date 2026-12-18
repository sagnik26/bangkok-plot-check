/**
 * What is on the plot now, from the map data: buildings and roads (OpenStreetMap).
 * The solver does not use this. The result only says what it assumes.
 */
import { makeFrame, toLocal } from '../geometry/project'
import { pointInRing, pointSegment, ringArea } from '../geometry/measure'
import { offset, overlap, pathsArea, plotPaths, polysToPaths } from '../geometry/clip'
import type { LngLat, Pt, RoadEdge } from '../rules/types'
import { CLASS_NAME, CLASS_WIDTH, NOT_GUESSED } from './roadGuess'
import type { Surroundings } from './surroundings'

/** The map data is drawn to about 0.6 m, so a neighbour on the plot line can reach this far in. */
const EDGE = 1 // m
const MIN_OVERLAP = 2 // m²
/** A building with this share of its area on the plot is on the plot. Otherwise it crosses the plot line. */
const INSIDE_SHARE = 0.9
/** Two outlines of one building in the map data share this much of the smaller one. */
const DUPLICATE_SHARE = 0.5

const ROAD_EDGE = 2 // m, a road line this near the plot line is on the line, not across the plot
const MIN_ROAD = 5 // m of road line inside the plot
const STEP = 1 // m between two test points on a road line
/** Two map tiles both hold the roads at their border. A line this near an earlier line is the same road. */
const SAME_LINE = 0.5 // m
/** The road that the plot faces: its line runs near a marked edge, in the same direction. */
const FACING = 6 // m
const PARALLEL = Math.cos((25 * Math.PI) / 180)

export type AffectedBuilding = {
  /** Place in the list of the map data. */
  index: number
  kind: 'inside' | 'crossing'
  /** A second outline of a building that is already in the list. Not counted and not drawn. */
  duplicate: boolean
}
export type CrossingRoad = { kind: string; name: string; length: number; isPublic: boolean }
export type Conflicts = {
  buildings: AffectedBuilding[]
  /** Number of buildings, without duplicates. */
  count: number
  crossing: number
  /** Longest first. */
  roads: CrossingRoad[]
  publicRoad: CrossingRoad | null
}

export const NO_CONFLICTS: Conflicts = { buildings: [], count: 0, crossing: 0, roads: [], publicRoad: null }

export function findConflicts(plot: LngLat[], roads: RoadEdge[], data: Surroundings): Conflicts {
  if (plot.length < 3) return NO_CONFLICTS
  const frame = makeFrame(plot)
  const ring = plot.map((p) => toLocal(frame, p))
  if (ringArea(ring) < 1) return NO_CONFLICTS
  const whole = plotPaths(ring)
  const inner = offset(whole, -EDGE)
  const xs = ring.map((p) => p.x), ys = ring.map((p) => p.y)
  const box = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }
  const outside = (pts: Pt[]) =>
    Math.max(...pts.map((p) => p.x)) < box.minX || Math.min(...pts.map((p) => p.x)) > box.maxX ||
    Math.max(...pts.map((p) => p.y)) < box.minY || Math.min(...pts.map((p) => p.y)) > box.maxY

  const found = data.buildings.flatMap((b, index) => {
    const [outer, ...holes] = b.rings.map((r) => r.slice(0, -1).map((p) => toLocal(frame, p)))
    if (!outer || outer.length < 3 || outside(outer)) return []
    const paths = polysToPaths([{ outer, holes }])
    if (pathsArea(overlap(paths, inner)) <= MIN_OVERLAP) return []
    const area = pathsArea(paths)
    const share = area > 0 ? pathsArea(overlap(paths, whole)) / area : 0
    return [{ index, paths, area, kind: share >= INSIDE_SHARE ? ('inside' as const) : ('crossing' as const) }]
  }).sort((a, b) => b.area - a.area)
  const kept: typeof found = []
  const buildings: AffectedBuilding[] = found.map((b) => {
    const duplicate = kept.some((k) => pathsArea(overlap(k.paths, b.paths)) > DUPLICATE_SHARE * b.area)
    if (!duplicate) kept.push(b)
    return { index: b.index, kind: b.kind, duplicate }
  })

  // Roads: the length of each road class inside the plot.
  const lengths = new Map<string, number>()
  const counted: { kind: string; a: Pt; b: Pt }[] = []
  const n = ring.length
  const clear = (p: Pt) => pointInRing(p, ring) && ring.every((a, i) => pointSegment(p, a, ring[(i + 1) % n]) > ROAD_EDGE)
  const marked = roads.filter((r) => r.edge < n).map((r) => ({ a: ring[r.edge], b: ring[(r.edge + 1) % n] }))
  for (const road of data.roads) {
    const kind = road.kind.replace(/_construction$/, '')
    if (!(kind in CLASS_WIDTH)) continue
    const line = road.line.map((p) => toLocal(frame, p))
    const earlier = counted.filter((s) => s.kind === kind)
    for (let i = 0; i + 1 < line.length; i++) {
      const a = line[i], b = line[i + 1]
      const length = Math.hypot(b.x - a.x, b.y - a.y)
      if (length < 0.01 || outside([a, b])) continue
      const facing = marked.filter((e) => {
        const el = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y) || 1
        return Math.abs((b.x - a.x) * (e.b.x - e.a.x) + (b.y - a.y) * (e.b.y - e.a.y)) / (length * el) > PARALLEL
      })
      counted.push({ kind, a, b })
      const steps = Math.max(1, Math.round(length / STEP))
      for (let k = 0; k < steps; k++) {
        const t = (k + 0.5) / steps
        const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
        if (clear(p) && !earlier.some((s) => pointSegment(p, s.a, s.b) < SAME_LINE) && !facing.some((e) => pointSegment(p, e.a, e.b) < FACING)) lengths.set(kind, (lengths.get(kind) ?? 0) + length / steps)
      }
    }
  }
  const crossing = [...lengths]
    .filter(([, length]) => length >= MIN_ROAD)
    .map(([kind, length]) => ({ kind, name: CLASS_NAME[kind], length, isPublic: !NOT_GUESSED.has(kind) }))
    .sort((a, b) => b.length - a.length)
  // The most important road names the warning: an expressway before a soi.
  const publicRoad = crossing.filter((r) => r.isPublic).sort((a, b) => CLASS_WIDTH[b.kind] - CLASS_WIDTH[a.kind])[0] ?? null
  return { buildings, count: kept.length, crossing: kept.filter((k) => k.kind === 'crossing').length, roads: crossing, publicRoad }
}
