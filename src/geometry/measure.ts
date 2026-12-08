/** Plain geometry. No polygon library here: the checklist uses this to test the results. */
import type { Poly, Pt, Ring } from '../rules/types'

export function signedArea(r: Ring): number {
  let a = 0
  for (let i = 0; i < r.length; i++) {
    const p = r[i], q = r[(i + 1) % r.length]
    a += p.x * q.y - q.x * p.y
  }
  return a / 2
}

export const ringArea = (r: Ring) => Math.abs(signedArea(r))

export const polysArea = (polys: Poly[]) =>
  polys.reduce((sum, p) => sum + ringArea(p.outer) - p.holes.reduce((h, r) => h + ringArea(r), 0), 0)

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)

export function pointSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x, dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy)
}

const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)

export function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d)
  return d1 * d2 < 0 && d3 * d4 < 0
}

export function segmentDistance(a: Pt, b: Pt, c: Pt, d: Pt): number {
  if (segmentsCross(a, b, c, d)) return 0
  return Math.min(pointSegment(a, c, d), pointSegment(b, c, d), pointSegment(c, a, b), pointSegment(d, a, b))
}

/** Smallest distance between any floor outline and the segment a-b. */
export function polysToSegment(polys: Poly[], a: Pt, b: Pt): number {
  let best = Infinity
  for (const poly of polys)
    for (const ring of [poly.outer, ...poly.holes])
      for (let i = 0; i < ring.length; i++)
        best = Math.min(best, segmentDistance(ring[i], ring[(i + 1) % ring.length], a, b))
  return best
}

export function pointInRing(p: Pt, r: Ring): boolean {
  let inside = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

export function centroid(r: Ring): Pt {
  const n = r.length || 1
  return { x: r.reduce((s, p) => s + p.x, 0) / n, y: r.reduce((s, p) => s + p.y, 0) / n }
}

export const MIN_PLOT_AREA = 50
export const MAX_PLOT_AREA = 200_000

/** null if the outline is usable, otherwise a plain reason. */
export function outlineProblem(r: Ring): string | null {
  const n = r.length
  if (n < 3) return 'The plot needs three corners or more.'
  if (n > 200) return 'The plot has too many corners (maximum 200).'
  for (let i = 0; i < n; i++) {
    if (dist(r[i], r[(i + 1) % n]) < 0.05) return 'Two corners are at the same place.'
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      const a = r[i], b = r[(i + 1) % n], c = r[j], d = r[(j + 1) % n]
      if (segmentDistance(a, b, c, d) < 0.02) return 'Two plot lines cross or touch.'
    }
  }
  const area = ringArea(r)
  if (area < MIN_PLOT_AREA) return `The plot is very small (less than ${MIN_PLOT_AREA} m²).`
  if (area > MAX_PLOT_AREA) return 'The plot is larger than 200,000 m². Draw one development plot.'
  return null
}
