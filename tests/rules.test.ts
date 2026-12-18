import { describe, expect, it } from 'vitest'
import { edgeSetback, requiredSpaces, roadSetback, type ParkingInput } from '../src/rules/limits'
import { countUnits, mixProblem } from '../src/rules/units'
import { parkingRate, floorRate } from '../src/rules/costs'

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

const parking = (over: Partial<ParkingInput> = {}): ParkingInput => ({
  type: 'condo', bigUnits: false, mix: null, assumptions: { officeShare: 75, condoShare: 75 }, ...over,
})

describe('parking (BMA cl. 83-85)', () => {
  it('counts office spaces from the office rooms only', () => {
    // 1,200 m² of use floors x 75% = 900 m² of rooms: 15 spaces.
    expect(requiredSpaces(parking({ type: 'office' }), 1600, 1200, 12)).toBe(15)
    expect(requiredSpaces(parking({ type: 'office', assumptions: { officeShare: 100, condoShare: 75 } }), 1600, 1200, 12)).toBe(20)
  })
  it('uses the office rooms for the 300 m² limit too', () => {
    expect(requiredSpaces(parking({ type: 'office' }), 500, 399, 9)).toBe(0) // 299 m² of rooms
    expect(requiredSpaces(parking({ type: 'office' }), 500, 400, 9)).toBe(5) // 300 m² of rooms
  })
  it('uses the larger of the two counts for a large office', () => {
    // Rooms: 4,800 x 75% / 60 = 60. Floor area: 6,000 / 120 = 50.
    expect(requiredSpaces(parking({ type: 'office' }), 6000, 4800, 20)).toBe(60)
    // Rooms: 4,800 x 40% / 60 = 32. Floor area: 50.
    expect(requiredSpaces(parking({ type: 'office', assumptions: { officeShare: 40, condoShare: 75 } }), 6000, 4800, 20)).toBe(50)
  })
  it('uses the larger count for a large condo', () => {
    expect(requiredSpaces(parking(), 6000, 5000, 20)).toBe(50) // 6000/120
    expect(requiredSpaces(parking({ bigUnits: true }), 6000, 4800, 20)).toBe(80) // 4800/60 units
    expect(requiredSpaces(parking(), 900, 900, 9)).toBe(0)
  })
  it('counts only the homes of 60 m² or more in a unit mix', () => {
    // 1,600 x 75% = 1,200 m² of homes. All of 59.9 m²: none needs a space. All of 60 m²: 20 homes.
    expect(requiredSpaces(parking({ mix: [{ size: 59.9, share: 100 }] }), 1600, 1600, 12)).toBe(0)
    expect(requiredSpaces(parking({ mix: [{ size: 60, share: 100 }] }), 1600, 1600, 12)).toBe(20)
  })
})

describe('unit mix', () => {
  it('names the problem of a mix that it cannot use', () => {
    expect(mixProblem([{ size: 19.9, share: 100 }])).toMatch(/at least 20 m² \(MR55 cl\. 19\)/)
    expect(mixProblem([{ size: 30, share: 70 }, { size: 65, share: 20 }])).toMatch(/add up to 90%/)
    expect(mixProblem([{ size: 20, share: 70 }, { size: 65, share: 30 }])).toBeNull()
    expect(mixProblem([])).not.toBeNull()
  })
  it('counts homes by their share and stays inside the net area', () => {
    const mix = [{ size: 30, share: 70 }, { size: 65, share: 30 }]
    // Average 40.5 m²: 4,050 m² holds 100 homes.
    expect(countUnits(mix, 4050).map((u) => u.count)).toEqual([70, 30])
    for (let area = 0; area < 3000; area += 37) {
      const units = countUnits(mix, area)
      expect(units.reduce((s, u) => s + u.count * u.size, 0)).toBeLessThanOrEqual(area + 1e-6)
      expect(units.every((u) => Number.isInteger(u.count) && u.count >= 0)).toBe(true)
    }
  })
})

describe('cost rates', () => {
  it('rise with the number of floors, and stop where the price list stops', () => {
    expect(floorRate('condo', 8)).toEqual({ low: 15_200, high: 20_300 })
    expect(floorRate('condo', 9)).toEqual({ low: 16_800, high: 23_600 })
    expect(floorRate('office', 61)).toBeNull()
    expect(parkingRate(6)).toEqual({ low: 14_000, high: 18_200 })
    expect(parkingRate(11)).toBeNull()
  })
})
