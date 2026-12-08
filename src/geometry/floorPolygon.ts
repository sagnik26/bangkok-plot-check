import type { Paths64 } from 'clipper2-ts'
import { edgeSetback } from '../rules/limits'
import type { RoadEdge, Ring } from '../rules/types'
import { plotPaths, removeThin, segmentBuffer, subtract, unionAll } from './clip'

/** Extra distance so that arc and rounding errors never make a setback too small. */
const MARGIN = 0.02

export type Site = { plot: Ring; widths: (number | null)[]; minWidth: number; base: Paths64 }

export function makeSite(plot: Ring, roads: RoadEdge[], minWidth: number): Site {
  const widths = plot.map((_, i) => roads.find((r) => r.edge === i)?.width ?? null)
  return { plot, widths, minWidth, base: plotPaths(plot) }
}

/** Setback of each edge, rounded up to 0.25 m (never less strict). */
export function setbacks(site: Site, top: number, floorNo: number, large: boolean): number[] {
  return site.widths.map((w) => Math.ceil(edgeSetback(w, top, floorNo, large) * 4 - 1e-6) / 4)
}

/** Allowed shape of one floor: the plot minus a strip along each edge. */
export function floorShape(site: Site, top: number, floorNo: number, large: boolean): Paths64 {
  const distances = setbacks(site, top, floorNo, large)
  const strips: Paths64 = []
  for (let i = 0; i < site.plot.length; i++) {
    const d = distances[i]
    if (d <= 0) continue
    strips.push(...segmentBuffer(site.plot[i], site.plot[(i + 1) % site.plot.length], d + MARGIN))
  }
  const rest = strips.length ? subtract(site.base, unionAll(strips)) : site.base
  return removeThin(rest, site.minWidth)
}
