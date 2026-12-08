/**
 * Automatic fixes for a plot that cannot hold a building.
 * Each fix returns a new outline, or null when it cannot help. The user can still drag the corners after it.
 */
import { makeFrame, toLngLat, toLocal } from '../geometry/project'
import { centroid, dist, outlineProblem } from '../geometry/measure'
import type { LngLat, Pt } from '../rules/types'
import { insidePart, zoneCheck } from './zones'

const valid = (r: Pt[]) => r.length >= 3 && !outlineProblem(r)

/** Convex hull (monotone chain), counter-clockwise. */
function hull(points: Pt[]): Pt[] {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
  const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const half = (list: Pt[]) => {
    const out: Pt[] = []
    for (const q of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop()
      out.push(q)
    }
    return out.slice(0, -1)
  }
  return [...half(p), ...half([...p].reverse())]
}

/**
 * Lines that cross, or two corners at one place.
 * First keep every corner and put them in order around the middle. If that is still not valid, use the outer shape (convex hull).
 */
export function untangle(plot: LngLat[]): LngLat[] | null {
  const frame = makeFrame(plot)
  const local: Pt[] = []
  for (const p of plot.map((q) => toLocal(frame, q))) if (!local.some((q) => dist(p, q) < 0.05)) local.push(p)
  if (local.length < 3) return null
  const middle = centroid(local)
  const ordered = [...local].sort((a, b) => Math.atan2(a.y - middle.y, a.x - middle.x) - Math.atan2(b.y - middle.y, b.x - middle.x))
  const fixed = valid(ordered) ? ordered : hull(local)
  return valid(fixed) ? fixed.map((p) => toLngLat(frame, p)) : null
}

/** Part of the plot is outside ย.9: keep the largest part that is inside. */
export function trimToZone(plot: LngLat[]): LngLat[] | null {
  const part = insidePart(plot)
  if (!part) return null
  const frame = makeFrame(part)
  return valid(part.map((p) => toLocal(frame, p))) ? part : null
}

/**
 * The plot is outside ย.9: move it, without a change in shape, towards the nearest ย.9 area.
 * Stop at the first place where it is fully inside. If no such place is found, keep the part that is inside.
 */
export function moveIntoZone(plot: LngLat[], nearest: LngLat): LngLat[] | null {
  const frame = makeFrame(plot)
  const local = plot.map((p) => toLocal(frame, p))
  const from = centroid(local)
  const to = toLocal(frame, nearest)
  const dx = to.x - from.x, dy = to.y - from.y
  const length = Math.hypot(dx, dy) || 1
  const radius = Math.max(...local.map((p) => dist(p, from)))
  const moved = (d: number) => local.map((p) => toLngLat(frame, { x: p.x + (dx / length) * d, y: p.y + (dy / length) * d }))
  // From the nearest point, go further in by up to two plot widths.
  for (let d = length; d <= length + radius * 4; d += Math.max(5, radius / 4)) {
    const candidate = moved(d)
    if (zoneCheck(candidate).status === 'inside') return candidate
  }
  return trimToZone(moved(length))
}

/** The longest edge: the most likely road edge when the map data shows no road. */
export function longestEdge(plot: LngLat[]): number {
  const frame = makeFrame(plot)
  const local = plot.map((p) => toLocal(frame, p))
  let best = 0
  local.forEach((p, i) => {
    if (dist(p, local[(i + 1) % local.length]) > dist(local[best], local[(best + 1) % local.length])) best = i
  })
  return best
}
