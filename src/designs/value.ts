/** First numbers for a purchase decision. All of them are assumptions: they do not change a rule check. */
import { parkingRate, floorRate, type Range } from '../rules/costs'
import { netArea } from '../rules/limits'
import type { Design, SolveInput } from '../rules/types'

/** The user's own cost rates in baht per m². null = not filled in. */
export type OwnRates = { useLow: number | null; useHigh: number | null; parkingLow: number | null; parkingHigh: number | null }

export type Value = {
  /** Saleable area of a condo, or lettable area of an office. */
  net: number
  cost: Range | null
  /** Cost per m² of saleable or lettable area. */
  perNet: Range | null
  /** Why there is no cost. */
  why?: string
}

const ordered = (low: number | null, high: number | null): Range | null =>
  low === null || high === null ? null : { low: Math.min(low, high), high: Math.max(low, high) }

export function valueOf(input: Pick<SolveInput, 'type' | 'bigUnits' | 'mix' | 'assumptions'>, design: Design, own: OwnRates | null): Value | null {
  if (!design.passes || !design.floors.length) return null
  const net = netArea(input, design.usable)
  const parkingFloors = design.floors.filter((f) => f.parking).length
  const use = own ? ordered(own.useLow, own.useHigh) : floorRate(input.type, design.floors.length)
  const parking = !parkingFloors ? { low: 0, high: 0 } : own ? ordered(own.parkingLow, own.parkingHigh) : parkingRate(parkingFloors)
  if (!use || !parking)
    return { net, cost: null, perNet: null, why: own ? 'Fill in the cost rates in Options to see a cost.' : 'The price list has no price for this number of floors.' }
  const parkingArea = design.gfa - design.usable
  const cost = { low: design.usable * use.low + parkingArea * parking.low, high: design.usable * use.high + parkingArea * parking.high }
  return { net, cost, perNet: net > 0 ? { low: cost.low / net, high: cost.high / net } : null }
}
