/** Data that an earlier version saved in the browser must still load. */
import { describe, expect, it } from 'vitest'
import { readSaved } from '../src/state/store'
import { DEFAULT_ASSUMPTIONS } from '../src/rules/yor9'

const plot = [[100.521, 13.6916], [100.5206, 13.6919], [100.5202, 13.6915]]
const old = { plot, roads: [{ edge: 0, width: 12 }], type: 'condo', bigUnits: true, station: false, demo: null }

describe('readSaved', () => {
  it('loads data from version 1.0, with the new fields empty', () => {
    expect(readSaved(old)).toMatchObject({ plot, bigUnits: true, maxFloors: null, mix: null, rates: null, assumptions: DEFAULT_ASSUMPTIONS })
  })
  it('keeps the new fields', () => {
    const now = { ...old, maxFloors: 12, mix: [{ size: 30, share: 100 }], rates: { useLow: 20000, useHigh: null, parkingLow: null, parkingHigh: null } }
    expect(readSaved(now)).toMatchObject({ maxFloors: 12, mix: now.mix, rates: now.rates })
  })
  it('drops values that cannot be used', () => {
    expect(readSaved({ ...old, maxFloors: -3, mix: [{ size: 1, share: 400 }], rates: { useLow: 'x' } })).toMatchObject({
      maxFloors: null, mix: null, rates: { useLow: null, useHigh: null, parkingLow: null, parkingHigh: null },
    })
  })
})
