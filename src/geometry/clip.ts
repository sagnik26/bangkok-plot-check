/** Thin layer on Clipper2. Coordinates go in as metres and are scaled to millimetres. */
import { EndType, FillRule, JoinType, area, difference, inflatePaths, intersect, pointInPolygon, PointInPolygonResult, union, type Paths64 } from 'clipper2-ts'
import type { Poly, Pt, Ring } from '../rules/types'

const S = 1000
const ARC_TOLERANCE = 0.01 * S

export const toPath = (r: Ring) => r.map((p) => ({ x: Math.round(p.x * S), y: Math.round(p.y * S) }))
const fromPath = (p: Paths64[number]): Ring => p.map((q) => ({ x: q.x / S, y: q.y / S }))

/** Plot ring as a Clipper path with positive orientation. */
export function plotPaths(r: Ring): Paths64 {
  const path = toPath(r)
  if (area(path) < 0) path.reverse()
  return [path]
}

/** All points within distance d of the segment a-b (round ends). */
export function segmentBuffer(a: Pt, b: Pt, d: number): Paths64 {
  return inflatePaths([toPath([a, b])], d * S, JoinType.Round, EndType.Round, 2, ARC_TOLERANCE)
}

export const unionAll = (paths: Paths64) => union(paths, FillRule.NonZero)
export const subtract = (a: Paths64, b: Paths64) => difference(a, b, FillRule.NonZero)
export const overlap = (a: Paths64, b: Paths64) => intersect(a, b, FillRule.NonZero)
export const offset = (a: Paths64, d: number) => inflatePaths(a, d * S, JoinType.Miter, EndType.Polygon, 2)
export const pathsArea = (paths: Paths64) => paths.reduce((s, p) => s + area(p), 0) / (S * S)

/** Remove all parts that are narrower than width. */
export function removeThin(paths: Paths64, width: number): Paths64 {
  if (!paths.length || width <= 0) return paths
  const r = width / 2 - 0.01
  return overlap(offset(offset(paths, -r), r), paths)
}

/** Group outer rings with their holes. Largest piece first. */
export function toPolys(paths: Paths64): Poly[] {
  const outers = paths.filter((p) => area(p) > 0).sort((a, b) => area(b) - area(a))
  const holes = paths.filter((p) => area(p) < 0)
  return outers
    .filter((o) => area(o) / (S * S) > 1)
    .map((o) => ({
      outer: fromPath(o),
      holes: holes.filter((h) => pointInPolygon(h[0], o) !== PointInPolygonResult.IsOutside).map(fromPath),
    }))
}

export const polysToPaths = (polys: Poly[]): Paths64 =>
  polys.flatMap((p) => {
    const outer = plotPaths(p.outer)[0]
    const holes = p.holes.map((h) => plotPaths(h)[0].slice().reverse())
    return [outer, ...holes]
  })
