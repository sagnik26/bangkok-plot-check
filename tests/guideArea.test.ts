import { describe, expect, it } from 'vitest'
import { checkCorner, SUGGESTED, SUGGESTED_ROADS } from '../src/state/tour/area'
import { outlineProblem } from '../src/geometry/measure'
import { makeFrame, toLocal } from '../src/geometry/project'
import { zoneCheck } from '../src/site/zones'

const [c1, c2, c3, c4] = SUGGESTED
const shift = (p: [number, number], dLng: number, dLat: number): [number, number] => [p[0] + dLng, p[1] + dLat]

describe('suggested plot', () => {
  it('is a usable plot inside ย.9 with the two road edges of example A', () => {
    const f = makeFrame(SUGGESTED)
    expect(outlineProblem(SUGGESTED.map((p) => toLocal(f, p)))).toBeNull()
    expect(zoneCheck(SUGGESTED).status).toBe('inside')
    expect(SUGGESTED_ROADS.map((r) => r.edge)).toEqual([0, 3])
  })
})

describe('checkCorner', () => {
  it('keeps a corner within the range', () => {
    const p = shift(c2, 0.00005, 0) // about 5 m
    expect(checkCorner([c1], p)).toEqual({ point: p, warning: null })
  })

  it('moves a corner far outside the range to the corner that the guide asked for', () => {
    const far = shift(c3, 0.002, 0) // about 200 m east of corner 3
    const r = checkCorner([c1], far)
    expect(r.point).toEqual(c2)
    expect(r.warning).toMatch(/Corner 2 is \d+ m from the green plot/)
  })

  it('moves a corner whose line crosses an earlier line', () => {
    // c1 -> c3 -> c2 -> c4 makes a bow tie: the last line crosses the first.
    const r = checkCorner([c1, c3, c2], c4)
    expect(r.warning).toMatch(/crosses an earlier line/)
  })
})
