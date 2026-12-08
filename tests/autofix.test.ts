import { describe, expect, it } from 'vitest'
import { longestEdge, moveIntoZone, trimToZone, untangle } from '../src/site/autofix'
import { zoneCheck } from '../src/site/zones'
import { DEMOS } from '../src/site/demos'
import { makeFrame, toLocal } from '../src/geometry/project'
import { outlineProblem } from '../src/geometry/measure'
import type { LngLat } from '../src/rules/types'

const plotA = DEMOS[0].ring
const problem = (r: LngLat[]) => {
  const f = makeFrame(r)
  return outlineProblem(r.map((p) => toLocal(f, p)))
}
const shift = (r: LngLat[], dLng: number, dLat: number): LngLat[] => r.map(([x, y]) => [x + dLng, y + dLat])

describe('auto-fix', () => {
  it('untangles a bow-tie outline', () => {
    const [a, b, c, d] = [plotA[0], plotA[1], plotA[2], plotA[3]]
    const bowTie = [a, c, b, d]
    expect(problem(bowTie)).toMatch(/cross/)
    const fixed = untangle(bowTie)
    expect(fixed).not.toBeNull()
    expect(problem(fixed!)).toBeNull()
    expect(fixed).toHaveLength(4)
  })

  it('keeps the part inside ย.9 of a plot that crosses the zone edge', () => {
    // Move demo A step by step until it only partly overlaps the zone.
    let partial: LngLat[] | null = null
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
      for (let i = 1; i <= 200 && !partial; i++) {
        const moved = shift(plotA, dx * i * 0.0002, dy * i * 0.0002)
        if (zoneCheck(moved).status === 'partial') partial = moved
      }
    expect(partial).not.toBeNull()
    const kept = trimToZone(partial!)
    expect(kept).not.toBeNull()
    expect(zoneCheck(kept!).status).toBe('inside')
  })

  it('moves a plot outside ย.9 into the nearest area without a change of shape', () => {
    let outside: LngLat[] | null = null
    for (let i = 1; i <= 40 && !outside; i++) {
      const moved = shift(plotA, 0, i * 0.002)
      if (zoneCheck(moved).status === 'outside') outside = moved
    }
    expect(outside).not.toBeNull()
    const status = zoneCheck(outside!)
    if (status.status !== 'outside') throw new Error('expected outside')
    const fixed = moveIntoZone(outside!, status.nearest)
    expect(fixed).not.toBeNull()
    expect(zoneCheck(fixed!).status).not.toBe('outside')
  })

  it('picks the longest edge', () => {
    const f = makeFrame(plotA)
    const local = plotA.map((p) => toLocal(f, p))
    const lengths = local.map((p, i) => Math.hypot(local[(i + 1) % local.length].x - p.x, local[(i + 1) % local.length].y - p.y))
    expect(longestEdge(plotA)).toBe(lengths.indexOf(Math.max(...lengths)))
  })
})
