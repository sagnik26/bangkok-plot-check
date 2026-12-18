import type { Paths64 } from 'clipper2-ts'
import { overlap, pathsArea, plotPaths, polysToPaths, removeThin, toPolys } from '../geometry/clip'
import { MAX_FLOORS } from '../geometry/envelope'
import { floorShape, setbacks, type Site } from '../geometry/floorPolygon'
import { dist, polysArea, ringArea, signedArea } from '../geometry/measure'
import { netArea, requiredSpaces } from '../rules/limits'
import { countUnits } from '../rules/units'
import { LARGE, MIN_PLATE, OPEN_SPACE_SHARE, YOR9 } from '../rules/yor9'
import type { Design, DesignId, Floor, Poly, Pt, SolveInput } from '../rules/types'
import { checkDesign, frontage } from './check'
import { plantedGround } from './planted'

type Shape = { paths: Paths64; polys: Poly[]; area: number }

/** Largest connected part: one building. */
const largest = (paths: Paths64): Shape => {
  const polys = toPolys(paths).slice(0, 1)
  return { paths: polysToPaths(polys), polys, area: polysArea(polys) }
}

export function makeShapeCache(site: Site) {
  const bySetbacks = new Map<string, Shape>()
  const byHeight = new Map<number, Shape>()
  return (top: number, floorNo: number, large: boolean): Shape => {
    const id = Math.round(top * 100) * 4 + (floorNo > 2 ? 2 : 0) + (large ? 1 : 0)
    let hit = byHeight.get(id)
    if (hit) return hit
    const key = setbacks(site, top, floorNo, large).join()
    hit = bySetbacks.get(key)
    if (!hit) bySetbacks.set(key, (hit = largest(floorShape(site, top, floorNo, large))))
    byHeight.set(id, hit)
    return hit
  }
}
type ShapeAt = ReturnType<typeof makeShapeCache>

/** Direction into the plot from the main road edge, and along that edge. */
function roadAxes(input: SolveInput): { into: Pt; along: Pt } {
  const n = input.plot.length
  const length = (i: number) => dist(input.plot[i], input.plot[(i + 1) % n])
  const main = [...input.roads].sort((a, b) => b.width - a.width || length(b.edge) - length(a.edge))[0]
  const a = input.plot[main.edge], b = input.plot[(main.edge + 1) % n]
  const along = { x: (b.x - a.x) / length(main.edge), y: (b.y - a.y) / length(main.edge) }
  const turn = signedArea(input.plot) > 0 ? 1 : -1
  return { along, into: { x: -turn * along.y, y: turn * along.x } }
}

/** Keep the part with dot(p, dir) <= t. */
function cut(paths: Paths64, dir: Pt, t: number): Paths64 {
  const side = { x: -dir.y, y: dir.x }
  const at = (u: number, v: number) => ({ x: dir.x * u + side.x * v, y: dir.y * u + side.y * v })
  return overlap(paths, plotPaths([at(t, -5000), at(t, 5000), at(-5000, 5000), at(-5000, -5000)]))
}

function cutToArea(shape: Shape, dir: Pt, target: number, minDepth: number): Shape {
  if (shape.area <= target) return shape
  const s = shape.polys.flatMap((p) => p.outer.map((q) => q.x * dir.x + q.y * dir.y))
  const min = Math.min(...s)
  let lo = Math.min(min + minDepth, Math.max(...s)), hi = Math.max(...s)
  if (pathsArea(cut(shape.paths, dir, lo)) >= target) return largest(cut(shape.paths, dir, lo))
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (pathsArea(cut(shape.paths, dir, mid)) > target) hi = mid
    else lo = mid
  }
  return largest(cut(shape.paths, dir, lo))
}

/** Reduce a floor plate to the target area. Stay near the road. */
function trimPlate(input: SolveInput, shape: Shape, target: number): Shape {
  if (shape.area <= target + 0.5) return shape
  const { into, along } = roadAxes(input)
  const depth = Math.max(input.assumptions.minWidth, Math.min(18, Math.sqrt(target)))
  let out = cutToArea(shape, into, target, depth)
  if (out.area > target + 0.5) out = cutToArea(out, along, target, Math.max(input.assumptions.minWidth, target / depth / 2))
  return largest(removeThin(out.paths, input.assumptions.minWidth))
}

type Candidate = { n: number; k: number; plate: number; gfa: number; usable: number; large: boolean; heights: number[] }

export type CaseOptions = { large: boolean; plateCap?: number; minHeight?: number }

export function largeAllowed(input: SolveInput): boolean {
  return frontage(input, LARGE.road) >= LARGE.frontage
}

function gfaLimit(input: SolveInput, plotArea: number, large: boolean): number {
  let limit = YOR9.far * plotArea
  if (!large) limit = Math.min(limit, LARGE.area - 1)
  else if (frontage(input, LARGE.bigRoad) < LARGE.frontage) limit = Math.min(limit, LARGE.bigArea)
  const officeOk = input.station || input.roads.some((r) => r.width >= YOR9.officeRoadWidth)
  if (input.type === 'office' && !officeOk) limit = Math.min(limit, YOR9.officeAreaLimit)
  return limit - 1
}

/** Smaller plates leave room for the front open space and the access ways. */
const PLATE_SHARES = [Infinity, 0.5, 0.42, 0.35, 0.3, 0.26, 0.23, 0.2, 0.16]

/** All feasible (floors, parking floors, plate) sets, from area values only. */
function candidates(input: SolveInput, shapeAt: ShapeAt, opts: CaseOptions): Candidate[] {
  if (opts.large && !largeAllowed(input)) return []
  const a = input.assumptions
  const useHeight = input.type === 'condo' ? a.condoFloor : a.officeFloor
  const plotArea = ringArea(input.plot)
  const share = OPEN_SPACE_SHARE[input.type]
  const maxGfa = gfaLimit(input, plotArea, opts.large)
  const out: Candidate[] = []
  const minPlate = opts.large ? MIN_PLATE.large : MIN_PLATE.low
  const caps = PLATE_SHARES.map((s) => Math.min(s * plotArea, opts.plateCap ?? Infinity))
  const plateCaps = [...new Set(caps)]

  for (let n = 1; n <= Math.min(MAX_FLOORS, input.maxFloors ?? MAX_FLOORS); n++) {
    let anyShape = false
    const done = new Set<number>()
    for (let k = 0; k < n && done.size < plateCaps.length; k++) {
      const heights: number[] = []
      const areas: number[] = []
      let top = 0
      for (let i = 1; i <= n; i++) {
        top += i <= k ? a.parkingFloor : useHeight
        if (!opts.large && top >= LARGE.height) break
        const area = shapeAt(top, i, opts.large).area
        if (area < minPlate) break
        heights.push(top)
        areas.push(Math.min(area, i > 1 ? areas[i - 2] : area))
      }
      if (areas.length < n) continue
      anyShape = true
      if (opts.minHeight && top < opts.minHeight) continue

      const gfaAt = (c: number) => areas.reduce((s, v) => s + Math.min(v, c), 0)
      const fits = (c: number) => {
        const gfa = gfaAt(c)
        return gfa <= maxGfa && c <= plotArea - Math.max(YOR9.osr * gfa, share * plotArea, share * c) - 1
      }
      plateCaps.forEach((cap, index) => {
        if (done.has(index)) return
        let lo = 0, hi = Math.min(areas[0], cap)
        if (fits(hi)) lo = hi
        else
          for (let i = 0; i < 24; i++) {
            const mid = (lo + hi) / 2
            if (fits(mid)) lo = mid
            else hi = mid
          }
        if (Math.min(areas[n - 1], lo) < minPlate - 0.5) return

        const gfa = gfaAt(lo)
        const parkingArea = areas.slice(0, k).reduce((s, v) => s + Math.min(v, lo), 0)
        const need = requiredSpaces(input, gfa, gfa - parkingArea, top)
        if (Math.floor((parkingArea * 0.998) / a.parkingSpaceArea) < need) return
        out.push({ n, k, plate: lo, gfa, usable: gfa - parkingArea, large: opts.large, heights })
        done.add(index) // the fewest parking floors give the most usable area
      })
    }
    if (!anyShape) break
  }
  return out
}

const floorOf = (c: Candidate, i: number, shape: Shape): Floor => ({
  index: i, bottom: i > 1 ? c.heights[i - 2] : 0, top: c.heights[i - 1], parking: i <= c.k, polys: shape.polys, area: shape.area,
})

const tooSmall = (c: Candidate, shape: Shape) => shape.area < (c.large ? MIN_PLATE.large : MIN_PLATE.low) * 0.9

/** Floors near the road that step back as the limits require. */
function buildStepped(input: SolveInput, shapeAt: ShapeAt, c: Candidate): Floor[] {
  const floors: Floor[] = []
  let below: Shape | null = null
  for (let i = 1; i <= c.n; i++) {
    let shape = shapeAt(c.heights[i - 1], i, c.large)
    if (below) {
      const inside = overlap(shape.paths, below.paths)
      // Keep the same object if nothing changes: it saves work in the checks.
      shape = Math.abs(pathsArea(inside) - below.area) < 0.05 ? below : largest(removeThin(inside, input.assumptions.minWidth))
    }
    shape = trimPlate(input, shape, c.plate)
    if (tooSmall(c, shape)) return []
    below = shape
    floors.push(floorOf(c, i, shape))
  }
  return floors
}

/** One footprint that fits the top floor, used for all floors. */
function buildStraight(input: SolveInput, shapeAt: ShapeAt, c: Candidate): Floor[] {
  const shape = trimPlate(input, shapeAt(c.heights[c.n - 1], c.n, c.large), c.plate)
  if (tooSmall(c, shape)) return []
  return c.heights.map((_, i) => floorOf(c, i + 1, shape))
}

/** Stepped floors first. If they lose much area, also try a straight block. */
function variants(input: SolveInput, shapeAt: ShapeAt, c: Candidate): Floor[][] {
  const stepped = buildStepped(input, shapeAt, c)
  const area = stepped.reduce((s, f) => s + f.area, 0)
  const list = area >= 0.97 * c.gfa ? [stepped] : [buildStraight(input, shapeAt, c), stepped]
  return list.filter((f) => f.length).sort((a, b) => b.reduce((s, f) => s + f.area, 0) - a.reduce((s, f) => s + f.area, 0))
}

const NAMES: Record<DesignId, string> = { max: 'Maximum area', open: 'More open space', tower: 'Tower' }

export function summarise(input: SolveInput, id: DesignId, floors: Floor[], reason?: string): Design {
  const checks = floors.length ? checkDesign(input, floors) : []
  const gfa = floors.reduce((s, f) => s + f.area, 0)
  const parking = floors.filter((f) => f.parking).reduce((s, f) => s + f.area, 0)
  const footprint = floors[0]?.area ?? 0
  const height = floors.length ? floors[floors.length - 1].top : 0
  const large = height >= LARGE.height || gfa >= LARGE.area
  const planted = plantedGround(input, floors[0]?.polys ?? [], large)
  return {
    id,
    name: NAMES[id],
    floors,
    large,
    gfa,
    usable: gfa - parking,
    height,
    footprint,
    openSpace: ringArea(input.plot) - footprint,
    spaces: Math.floor(parking / input.assumptions.parkingSpaceArea),
    planted: planted.polys,
    plantedArea: planted.area,
    units: input.type === 'condo' && input.mix && floors.length ? countUnits(input.mix, netArea(input, gfa - parking)) : null,
    checks,
    passes: floors.length > 0 && checks.every((c) => c.pass !== false),
    reason,
  }
}

/** Best design that passes every check. If none passes, return the best attempt with the reason. */
export function bestDesign(input: SolveInput, shapeAt: ShapeAt, id: DesignId, cases: CaseOptions[]): Design {
  const all = cases.flatMap((c) => candidates(input, shapeAt, c))
  // Areas within 1% count as equal: then the design with fewer floors wins.
  const step = Math.max(1, ...all.map((c) => c.usable)) * 0.01
  const list = all.sort((a, b) => Math.round(b.usable / step) - Math.round(a.usable / step) || a.n - b.n || b.usable - a.usable)
  let firstFail: Design | null = null
  const blocked = new Set<string>()
  const tries = { low: 0, large: 0 }
  for (const c of list) {
    const kind = c.large ? 'large' : 'low'
    if (tries[kind] >= 40) continue
    // A plate shape that fails a ground rule also fails with other floor counts.
    const shapeKey = `${c.large}|${Math.round(c.plate / 20)}|${c.n > 3}`
    if (blocked.has(shapeKey)) continue
    tries[kind]++
    for (const floors of variants(input, shapeAt, c)) {
      const design = summarise(input, id, floors)
      if (design.passes) return design
      if (design.checks.some((x) => x.pass === false && ['front', 'access', 'fire', 'planted'].includes(x.id))) blocked.add(shapeKey)
      // Show the lowest failed attempt: it is the easiest to read.
      if (!firstFail || design.floors.length < firstFail.floors.length) firstFail = design
    }
  }
  if (firstFail) {
    const bad = firstFail.checks.find((c) => c.pass === false)!
    return { ...firstFail, reason: `${bad.label}: needs ${bad.required}, has ${bad.actual} (${bad.clause}).` }
  }
  return summarise(input, id, [], whyNothing(input, shapeAt, cases))
}

export const floorsText = (n: number) => `${n} floor${n === 1 ? '' : 's'}`

function whyNothing(input: SolveInput, shapeAt: ShapeAt, cases: CaseOptions[]): string {
  const large = cases.every((c) => c.large)
  const a = input.assumptions
  const own = input.maxFloors ?? null
  if (large && !largeAllowed(input)) return `A tall building needs ${LARGE.frontage} m of frontage on a road ${LARGE.road} m or wider (MR33 cl. 2).`
  const plate = shapeAt(input.assumptions.parkingFloor, 1, large).area
  if (plate === 0) return `After the ${large ? '6 m ' : ''}setbacks, no part of the plot is ${input.assumptions.minWidth} m wide.`
  const minPlate = large ? MIN_PLATE.large : MIN_PLATE.low
  if (plate < minPlate) return `After the setbacks, the floor is ${Math.round(plate)} m². The smallest floor that we design is ${minPlate} m².`
  if (own !== null && cases.some((c) => c.minHeight)) {
    const highest = Math.max(a.parkingFloor, input.type === 'condo' ? a.condoFloor : a.officeFloor)
    const needed = Math.ceil(LARGE.height / highest - 1e-9)
    if (own < needed) return `A tower is ${LARGE.height} m or taller: at least ${needed} floors. Your maximum is ${floorsText(own)}.`
  }
  if (cases.some((c) => c.minHeight)) return `The setbacks and the height rule leave no floor plate that reaches ${LARGE.height} m.`
  if (own !== null) return `No design meets the open space and parking rules with your maximum of ${floorsText(own)}.`
  return 'The open space, parking and height rules cannot all be met on this plot.'
}
