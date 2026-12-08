import { describe, expect, it } from 'vitest'
import { envelope } from '../src/geometry/envelope'
import { floorShape, makeSite } from '../src/geometry/floorPolygon'
import { outlineProblem, polysArea, polysToSegment, ringArea } from '../src/geometry/measure'
import { pathsArea, toPolys } from '../src/geometry/clip'

/** 40 m (east) x 50 m (north). Edge 0 is the south edge, on the road. */
const rect = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 50 }, { x: 0, y: 50 }]

describe('floor shape on a rectangle, manual calculation', () => {
  const site = makeSite(rect, [{ edge: 0, width: 8 }], 8)

  it('floor 1: road 2 m, other sides 2 m', () => {
    // (40 - 2 - 2) x (50 - 2 - 2) = 36 x 46
    expect(pathsArea(floorShape(site, 3, 1, false))).toBeCloseTo(36 * 46, -1)
  })
  it('floor 7 at 21 m: road 2.5 m, other sides 3 m', () => {
    // (40 - 6) x (50 - 2.5 - 3) = 34 x 44.5
    expect(pathsArea(floorShape(site, 21, 7, false))).toBeCloseTo(34 * 44.5, -1)
  })
  it('large building: 6 m on all sides', () => {
    expect(pathsArea(floorShape(site, 3, 1, true))).toBeCloseTo(28 * 38, -1)
  })
  it('never comes closer than the setback', () => {
    const polys = toPolys(floorShape(site, 21, 7, false))
    expect(polysToSegment(polys, rect[0], rect[1])).toBeGreaterThanOrEqual(2.5)
    expect(polysToSegment(polys, rect[1], rect[2])).toBeGreaterThanOrEqual(3)
  })
  it('stops a low building below 23 m', () => {
    const e = envelope(site, 3, false)
    expect(e.floors).toHaveLength(7)
    expect(e.floors[6].top).toBe(21)
  })
  it('does not depend on the corner order', () => {
    const cw = makeSite([...rect].reverse(), [{ edge: 2, width: 8 }], 8)
    expect(pathsArea(floorShape(cw, 3, 1, false))).toBeCloseTo(pathsArea(floorShape(site, 3, 1, false)), 0)
  })
})

describe('unusual shapes', () => {
  /** L-shape with a 10 m wide arm. */
  const ell = [
    { x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 20 },
    { x: 10, y: 20 }, { x: 10, y: 60 }, { x: 0, y: 60 },
  ]
  it('removes an arm that becomes narrower than 8 m', () => {
    const polys = toPolys(floorShape(makeSite(ell, [{ edge: 0, width: 8 }], 8), 3, 1, false))
    // The 6 m arm (to y = 58) goes. A small stub can stay at the joint.
    expect(Math.max(...polys.flatMap((p) => p.outer.map((q) => q.y)))).toBeLessThan(23)
    expect(polysArea(polys)).toBeLessThan(ringArea(ell))
  })
  it('gives nothing for a plot that is too thin', () => {
    const thin = [{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 9, y: 80 }, { x: 0, y: 80 }]
    expect(floorShape(makeSite(thin, [{ edge: 0, width: 8 }], 8), 3, 1, false)).toHaveLength(0)
  })
  it('rejects lines that cross and very small plots', () => {
    const bow = [{ x: 0, y: 0 }, { x: 20, y: 20 }, { x: 20, y: 0 }, { x: 0, y: 20 }]
    expect(outlineProblem(bow)).toMatch(/cross/)
    expect(outlineProblem([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 0, y: 5 }])).toMatch(/small/)
    expect(outlineProblem(rect)).toBeNull()
  })
})
