/**
 * Estimate of the ground that can be planted (2013 plan cl. 16).
 * It is the plot without the building, the car way from a road and, for a large building,
 * the 6 m fire road. We do not count the fire road as permeable ground: that is not verified.
 */
import { dist, polysArea, signedArea } from '../geometry/measure'
import { offset, plotPaths, polysToPaths, removeThin, subtract, toPolys } from '../geometry/clip'
import { LARGE, PLANTING } from '../rules/yor9'
import type { Poly, SolveInput } from '../rules/types'

/** The car way: straight in from the widest road, to the depth of the middle of the building. */
function carWay(input: SolveInput, footprint: Poly[], width: number) {
  const n = input.plot.length
  const length = (i: number) => dist(input.plot[i], input.plot[(i + 1) % n])
  const main = [...input.roads].sort((a, b) => b.width - a.width || length(b.edge) - length(a.edge))[0]
  if (!main) return []
  const a = input.plot[main.edge], b = input.plot[(main.edge + 1) % n], len = length(main.edge)
  const along = { x: (b.x - a.x) / len, y: (b.y - a.y) / len }
  const turn = signedArea(input.plot) > 0 ? 1 : -1
  const into = { x: -turn * along.y, y: turn * along.x }
  const corners = footprint[0].outer
  const mid = { x: corners.reduce((s, p) => s + p.x, 0) / corners.length, y: corners.reduce((s, p) => s + p.y, 0) / corners.length }
  const half = width / 2
  const s = (mid.x - a.x) * along.x + (mid.y - a.y) * along.y
  const at = len > width ? Math.min(len - half, Math.max(half, s)) : len / 2
  const depth = Math.max(1, (mid.x - a.x) * into.x + (mid.y - a.y) * into.y)
  const point = (u: number, v: number) => ({ x: a.x + along.x * u + into.x * v, y: a.y + along.y * u + into.y * v })
  return plotPaths([point(at - half, -1), point(at + half, -1), point(at + half, depth), point(at - half, depth)])
}

export function plantedGround(input: SolveInput, footprint: Poly[], large: boolean): { polys: Poly[]; area: number } {
  if (!footprint.length) return { polys: [], area: 0 }
  const building = polysToPaths(footprint)
  const open = subtract(plotPaths(input.plot), large ? offset(building, LARGE.setback) : building)
  const way = carWay(input, footprint, large ? LARGE.access : PLANTING.way)
  const polys = toPolys(removeThin(way.length ? subtract(open, way) : open, PLANTING.minWidth))
  return { polys, area: polysArea(polys) }
}
