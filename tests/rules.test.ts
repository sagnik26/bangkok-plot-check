import { describe, expect, it } from 'vitest'
import { edgeSetback, requiredSpaces, roadSetback } from '../src/rules/limits'

describe('road setback (BMA cl. 50)', () => {
  it('measures 6 m from the centreline for a road below 10 m', () => {
    expect(roadSetback(6)).toBe(3)
    expect(roadSetback(8)).toBe(2)
  })
  it('uses W/10 from 10 m to 20 m and 2 m above', () => {
    expect(roadSetback(10)).toBe(1)
    expect(roadSetback(18)).toBeCloseTo(1.8)
    expect(roadSetback(30)).toBe(2)
  })
})

describe('edge setback', () => {
  it('applies cl. 54 by floor number or height', () => {
    expect(edgeSetback(null, 6, 2, false)).toBe(2)
    expect(edgeSetback(null, 9, 3, false)).toBe(3) // floor 3, although only 9 m high
    expect(edgeSetback(null, 9.5, 2, false)).toBe(3) // above 9 m
  })
  it('applies the height rule on a road edge (cl. 49)', () => {
    // 8 m road, 21 m high: 21/2 - 8 = 2.5 m is more than the 2 m road setback
    expect(edgeSetback(8, 21, 7, false)).toBeCloseTo(2.5)
  })
  it('uses 6 m for a large building (MR33)', () => {
    expect(edgeSetback(null, 3, 1, true)).toBe(6)
    expect(edgeSetback(12, 30, 10, true)).toBe(6)
  })
})

describe('parking (BMA cl. 83-85)', () => {
  it('counts office spaces per 60 m² of office area, without parking floors', () => {
    expect(requiredSpaces('office', false, 1200, 900, 12)).toBe(15)
    expect(requiredSpaces('office', false, 400, 280, 9)).toBe(0) // under 300 m² of office area
  })
  it('uses the larger count for a large building', () => {
    expect(requiredSpaces('condo', false, 6000, 5000, 20)).toBe(50) // 6000/120
    expect(requiredSpaces('condo', true, 6000, 4800, 20)).toBe(80) // 4800/60 units
    expect(requiredSpaces('condo', false, 900, 900, 9)).toBe(0)
  })
})
