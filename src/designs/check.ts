/**
 * Independent checklist. It measures the finished floors with plain geometry.
 * It does not use the cut code of the generator.
 */
import { dist, pointInRing, pointSegment, polysArea, polysToSegment, ringArea, signedArea } from '../geometry/measure'
import { offset, plotPaths, polysToPaths, subtract, toPolys, unionAll } from '../geometry/clip'
import { requiredSpaces, roadSetback } from '../rules/limits'
import { plantedGround } from './planted'
import { FRONT_SIDE, LARGE, OPEN_SPACE_SHARE, SIDE_SETBACK, YOR9 } from '../rules/yor9'
import type { Check, Floor, Poly, Pt, SolveInput } from '../rules/types'

const TOL = 0.011
const m = (v: number) => `${v.toFixed(1)} m`
const m2 = (v: number) => `${Math.round(v).toLocaleString('en-US')} m²`

type Edge = { i: number; a: Pt; b: Pt; width: number | null; length: number }

function edgesOf(input: SolveInput): Edge[] {
  return input.plot.map((a, i) => {
    const b = input.plot[(i + 1) % input.plot.length]
    return { i, a, b, width: input.roads.find((r) => r.edge === i)?.width ?? null, length: dist(a, b) }
  })
}

/** Longest connected run of road edges with the minimum width. */
export function frontage(input: SolveInput, minWidth: number): number {
  const edges = edgesOf(input)
  const ok = (e: Edge) => e.width !== null && e.width >= minWidth
  if (edges.every(ok)) return edges.reduce((s, e) => s + e.length, 0)
  const start = edges.findIndex((e) => !ok(e))
  let best = 0, run = 0
  for (let k = 1; k <= edges.length; k++) {
    const e = edges[(start + k) % edges.length]
    run = ok(e) ? run + e.length : 0
    best = Math.max(best, run)
  }
  return best
}

/** The road area in front of a road edge (outside the plot). */
function roadStrip(input: SolveInput, e: Edge) {
  const turn = signedArea(input.plot) > 0 ? 1 : -1
  const out = { x: (turn * (e.b.y - e.a.y)) / e.length, y: (-turn * (e.b.x - e.a.x)) / e.length }
  const move = (p: Pt) => ({ x: p.x + out.x * 20, y: p.y + out.y * 20 })
  return plotPaths([e.a, e.b, move(e.b), move(e.a)])
}

/** Is there a clear way of the given width from a road to the building? */
function hasAccess(input: SolveInput, footprint: Poly[], width: number, minRoad: number): boolean {
  const half = width / 2 - 0.05
  const roads = edgesOf(input).filter((e) => e.width !== null && e.width >= minRoad)
  const land = unionAll([...plotPaths(input.plot), ...roads.flatMap((r) => roadStrip(input, r))])
  const ways = toPolys(offset(subtract(land, polysToPaths(footprint)), -half))
  const reach = width / 2 + 0.2
  return ways.some(
    (w) =>
      roads.some((r) => polysToSegment([w], r.a, r.b) <= reach) &&
      footprint.some((f) => f.outer.some((p, i) => polysToSegment([w], p, f.outer[(i + 1) % f.outer.length]) <= reach)),
  )
}

/** Outline edges of the footprint with their outward normal. */
function sides(footprint: Poly[]) {
  return footprint.flatMap((poly) => {
    const turn = signedArea(poly.outer) > 0 ? 1 : -1
    return poly.outer.map((a, i) => {
      const b = poly.outer[(i + 1) % poly.outer.length]
      const length = dist(a, b) || 1e-9
      const normal = { x: (turn * (b.y - a.y)) / length, y: (-turn * (b.x - a.x)) / length }
      return { a, b, length, normal, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
    })
  })
}

/** BMA cl. 53: building side along the road, or else cl. 52(6): a front open space. */
function frontCheck(input: SolveInput, footprint: Poly[], floorCount: number): Check {
  const list = sides(footprint)
  const perimeter = list.reduce((s, e) => s + e.length, 0)
  const roads = edgesOf(input).filter((e) => e.width !== null)
  const onRoad = list
    .filter((s) =>
      roads.some((r) => {
        const rx = (r.b.x - r.a.x) / r.length, ry = (r.b.y - r.a.y) / r.length
        const parallel = Math.abs(((s.b.x - s.a.x) * rx + (s.b.y - s.a.y) * ry) / s.length) > Math.SQRT1_2
        const toward = { x: (r.a.x + r.b.x) / 2 - s.mid.x, y: (r.a.y + r.b.y) / 2 - s.mid.y }
        const faces = s.normal.x * toward.x + s.normal.y * toward.y > 0
        return parallel && faces && pointSegment(s.mid, r.a, r.b) <= FRONT_SIDE.distance
      }),
    )
    .reduce((sum, s) => sum + s.length, 0)
  if (onRoad > perimeter * FRONT_SIDE.share) {
    return {
      id: 'front',
      label: 'Building side on a road',
      required: `over ${m(perimeter * FRONT_SIDE.share)} within ${FRONT_SIDE.distance} m`,
      actual: m(onRoad),
      pass: true,
      clause: 'BMA cl. 53',
    }
  }
  const depth = floorCount > 3 ? 12 : 6
  const clear = list
    .filter((s) => {
      const probe = [0.1, 0.5, 0.9].map((t) => ({
        x: s.a.x + (s.b.x - s.a.x) * t + s.normal.x * (depth - 0.1),
        y: s.a.y + (s.b.y - s.a.y) * t + s.normal.y * (depth - 0.1),
      }))
      return probe.every((p) => pointInRing(p, input.plot))
    })
    .reduce((sum, s) => sum + s.length, 0)
  const pass = clear >= perimeter / 6 && hasAccess(input, footprint, 6, 0)
  return {
    id: 'front',
    label: 'Front open space and 6 m way to a road',
    required: `${depth} m deep along ${m(perimeter / 6)}`,
    actual: pass ? `${m(clear)} with access` : `${m(clear)}${clear >= perimeter / 6 ? ', no 6 m way' : ''}`,
    pass,
    clause: 'BMA cl. 52(6), 53',
  }
}

export function checkDesign(input: SolveInput, floors: Floor[]): Check[] {
  const edges = edgesOf(input)
  const plotArea = ringArea(input.plot)
  const areas = floors.map((f) => polysArea(f.polys))
  const gfa = areas.reduce((s, a) => s + a, 0)
  const height = floors.length ? floors[floors.length - 1].top : 0
  const footprint = Math.max(0, ...areas)
  const open = plotArea - footprint
  const large = height >= LARGE.height || gfa >= LARGE.area
  const share = OPEN_SPACE_SHARE[input.type]
  const checks: Check[] = []
  const add = (id: string, label: string, required: string, actual: string, pass: boolean | null, clause: string) =>
    checks.push({ id, label, required, actual, pass, clause })

  add('far', 'Floor area ratio', `at most ${YOR9.far}.00 (${m2(YOR9.far * plotArea)})`, `${(gfa / plotArea).toFixed(2)} (${m2(gfa)})`, gfa <= YOR9.far * plotArea + 0.5, '2013 plan cl. 16')

  const needOpen = Math.max(share * plotArea, share * footprint)
  add('open', 'Open space', `at least ${m2(needOpen)} (${share * 100}%)`, m2(open), open >= needOpen - 0.5, 'BMA cl. 52, MR55 cl. 33, MR33 cl. 6')
  add('osr', 'Open space ratio', `at least ${(YOR9.osr * 100).toFixed(1)}% of floor area`, `${gfa ? ((open / gfa) * 100).toFixed(1) : '0'}%`, open >= YOR9.osr * gfa - 0.5, '2013 plan cl. 16')
  // An estimate: the plot without the building, the car way and the fire road.
  const needPlanted = Math.max(needOpen, YOR9.osr * gfa) * YOR9.plantedShare
  const planted = plantedGround(input, floors[0]?.polys ?? [], large).area
  add('planted', 'Ground for planting (estimate)', `at least ${m2(needPlanted)}`, `about ${m2(planted)}`, planted >= needPlanted - 0.5, '2013 plan cl. 16')

  const inside = floors.every((f) => f.polys.every((p) => p.outer.every((q) => pointInRing(q, input.plot))))
  const stacked = floors.every((f, i) =>
    i === 0 || f.polys === floors[i - 1].polys || f.polys.every((p) => p.outer.every((q) => floors[i - 1].polys.some((b) =>
      pointInRing(q, b.outer) || b.outer.some((a, k) => pointSegment(q, a, b.outer[(k + 1) % b.outer.length]) < 0.05)))))
  add('inside', 'Inside the plot, each floor on the floor below', 'yes', inside && stacked ? 'yes' : 'no', inside && stacked, 'geometry')

  // Floors often share one outline, so measure each outline once.
  const measured = new Map<Poly[], number[]>()
  const distances = floors.map((f) => {
    let d = measured.get(f.polys)
    if (!d) measured.set(f.polys, (d = edges.map((e) => polysToSegment(f.polys, e.a, e.b))))
    return d
  })
  let roadNo = 0
  for (const e of edges) {
    if (e.width === null) continue
    roadNo++
    const need = Math.max(roadSetback(e.width), large ? LARGE.setback : 0)
    const got = Math.min(...distances.map((d) => d[e.i]))
    add(`road${e.i}`, `Road ${roadNo} setback (${e.width} m road)`, `at least ${m(need)}`, m(got), got >= need - TOL, large ? 'BMA cl. 50, MR33 cl. 4' : 'BMA cl. 50, MR55 cl. 41')
    let worst = { margin: Infinity, top: 0, limit: 0 }
    floors.forEach((f, i) => {
      const limit = 2 * (distances[i][e.i] + e.width!)
      if (limit - f.top < worst.margin) worst = { margin: limit - f.top, top: f.top, limit }
    })
    add(`height${e.i}`, `Road ${roadNo} height limit`, `at most ${m(worst.limit)} at this point`, m(worst.top), worst.margin >= -2 * TOL, 'BMA cl. 49, MR55 cl. 44')
  }

  const others = edges.filter((e) => e.width === null)
  if (others.length) {
    let worst = { margin: Infinity, need: 0, got: 0 }
    floors.forEach((f, i) => {
      const high = f.index > SIDE_SETBACK.lowMaxFloor || f.top > SIDE_SETBACK.lowMaxHeight
      const need = large ? LARGE.setback : high ? SIDE_SETBACK.high : SIDE_SETBACK.low
      for (const e of others) {
        const got = distances[i][e.i]
        if (got - need < worst.margin) worst = { margin: got - need, need, got }
      }
    })
    add('side', 'Side and rear setbacks', `at least ${m(worst.need)}`, m(worst.got), worst.margin >= -TOL, large ? 'MR33 cl. 4' : 'BMA cl. 54, 55')
  }

  const ground = floors[0]?.polys ?? []
  if (!large) {
    add('class', 'Below the high-rise and extra-large limits', `under ${LARGE.height} m and ${m2(LARGE.area)}`, `${m(height)}, ${m2(gfa)}`, true, 'MR33 cl. 1')
  } else {
    const minRoad = gfa > LARGE.bigArea ? LARGE.bigRoad : LARGE.road
    const front = frontage(input, minRoad)
    add('frontage', `Frontage on a road ${minRoad} m or wider`, `at least ${LARGE.frontage} m`, m(front), front >= LARGE.frontage - TOL, 'MR33 cl. 2')
    const access = front >= LARGE.frontage - TOL && hasAccess(input, ground, LARGE.access, minRoad)
    add('access', 'Clear way from the road to the building', `${LARGE.access} m wide`, access ? 'yes' : 'a narrower way only', access, 'MR33 cl. 2')
    const ring = Math.min(...edges.map((e) => polysToSegment(ground, e.a, e.b)))
    add('fire', 'Fire road around the building', `${LARGE.setback} m clear`, m(ring), ring >= LARGE.setback - TOL, 'MR33 cl. 3')
  }

  if (floors.length) checks.push(frontCheck(input, ground, floors.length))

  const parkingArea = floors.reduce((s, f, i) => s + (f.parking ? areas[i] : 0), 0)
  const need = requiredSpaces(input, gfa, gfa - parkingArea, height)
  const got = Math.floor(parkingArea / input.assumptions.parkingSpaceArea)
  add('parking', 'Car parking spaces', `at least ${need}`, `${got}`, got >= need, 'BMA cl. 83-85')

  if (input.type === 'office' && gfa > YOR9.officeAreaLimit) {
    const road = Math.max(0, ...input.roads.map((r) => r.width))
    const pass = road >= YOR9.officeRoadWidth || input.station
    add('office', 'Office over 10,000 m²', `road ${YOR9.officeRoadWidth} m or station within ${YOR9.stationDistance} m`, `${road} m road, station ${input.station ? 'yes' : 'no'}`, pass, '2013 plan cl. 16(10)')
  }
  return checks
}
