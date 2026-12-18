/**
 * What would let the user build more. Each line is a new run of the solver with one changed input.
 * The road width is a fact to check, not a choice: see the text in the panel.
 */
import { dist } from '../geometry/measure'
import { LARGE, YOR9 } from '../rules/yor9'
import type { RoadEdge, SolveInput, SolveResult } from '../rules/types'
import { frontage } from './check'
import { solve } from './solve'

export type More = { id: string; change: string; gfa: number; floors: number; gain: number; tower: boolean }

/** A gain below this share is not worth a line. */
const MIN_GAIN = 0.01
/** Two edges of one road bend less than this. */
const SAME_ROAD = Math.cos((35 * Math.PI) / 180)

/** The widest road, with the edges next to it that continue the same road. */
export function mainRoad(input: SolveInput): number[] {
  const n = input.plot.length
  const point = (i: number) => input.plot[((i % n) + n) % n]
  const length = (i: number) => dist(point(i), point(i + 1))
  const roads = new Map(input.roads.map((r) => [r.edge, r.width]))
  const main = [...input.roads].sort((a, b) => b.width - a.width || length(b.edge) - length(a.edge))[0]
  if (!main) return []
  const straight = (i: number, j: number) => {
    const a = point(i), b = point(i + 1), c = point(j), d = point(j + 1)
    return ((b.x - a.x) * (d.x - c.x) + (b.y - a.y) * (d.y - c.y)) / (length(i) * length(j)) > SAME_ROAD
  }
  const out = [main.edge]
  for (const step of [1, -1])
    for (let e = main.edge, k = 1; k < n; k++) {
      const next = (((e + step) % n) + n) % n
      if (out.includes(next) || roads.get(next) !== main.width || !straight(e, next)) break
      out.push(next)
      e = next
    }
  return out
}

export function whatMore(input: SolveInput, base: SolveResult): More[] {
  if (!base.ok || !input.roads.length) return []
  const now = base.designs[0]
  const hadTower = base.designs.some((d) => d.id === 'tower' && d.passes)
  const widest = Math.max(...input.roads.map((r) => r.width))
  const edges = mainRoad(input)
  const widen = (width: number): RoadEdge[] => input.roads.map((r) => (edges.includes(r.edge) ? { ...r, width } : r))
  const office = input.type === 'office'

  const out: More[] = []
  const add = (id: string, change: string, changed: SolveInput, atLeast: number): number => {
    const r = solve(changed)
    const best = r.ok ? r.designs[0] : null
    if (!r.ok || !best?.passes || best.usable <= atLeast * (1 + MIN_GAIN) + 1) return atLeast
    out.push({
      id, change, gfa: best.gfa, floors: best.floors.length, gain: best.gfa - (now.passes ? now.gfa : 0),
      tower: !hadTower && r.designs.some((d) => d.id === 'tower' && d.passes),
    })
    return best.usable
  }

  const start = now.passes ? now.usable : 0
  let best = start
  const widths = [LARGE.road, ...(office && !input.station ? [YOR9.officeRoadWidth] : []), LARGE.bigRoad]
  for (const width of widths) {
    if (widest >= width) continue
    const changed = { ...input, roads: widen(width) }
    if (frontage(changed, width) < LARGE.frontage) continue
    // A wider road shows only if it gives more than the road width before it.
    best = add(`road${width}`, `If the road is ${width} m wide, not ${widest} m`, changed, best)
  }
  if (office && !input.station && widest < YOR9.officeRoadWidth)
    add('station', `If a rail station is within ${YOR9.stationDistance} m`, { ...input, station: true }, start)
  return out
}
