/** Number of homes for a unit mix. An estimate from areas, not a floor plan. */
import { MIN_UNIT_SIZE, PARKING } from './yor9'
import type { UnitCount, UnitType } from './types'

export const MAX_UNIT_SIZE = 500
export const MAX_UNIT_TYPES = 5

/** null if the mix can be used, otherwise a plain reason. */
export function mixProblem(mix: UnitType[]): string | null {
  if (!mix.length) return 'Add one unit type or more.'
  if (mix.some((u) => !(u.size >= MIN_UNIT_SIZE))) return `A unit must be at least ${MIN_UNIT_SIZE} m² (MR55 cl. 19).`
  if (mix.some((u) => !(u.size <= MAX_UNIT_SIZE))) return `Enter a unit size up to ${MAX_UNIT_SIZE} m².`
  if (mix.some((u) => !(u.share > 0 && u.share <= 100))) return 'Enter a share from 1% to 100% for each type.'
  const total = mix.reduce((s, u) => s + u.share, 0)
  if (Math.abs(total - 100) > 0.01) return `The shares must add up to 100%. Now they add up to ${Number(total.toFixed(1))}%.`
  return null
}

/** Homes of each type that fit in the net area. The shares are shares of the number of homes. */
export function countUnits(mix: UnitType[], netArea: number): UnitCount[] {
  const average = mix.reduce((s, u) => s + (u.size * u.share) / 100, 0)
  for (let total = Math.max(0, Math.floor(netArea / average + 1e-9)); ; total--) {
    const exact = mix.map((u) => (total * u.share) / 100)
    const counts = exact.map((v) => Math.floor(v + 1e-9))
    // The homes that remain go to the types with the largest fractions.
    const order = exact.map((v, i) => ({ i, rest: v - counts[i] })).sort((a, b) => b.rest - a.rest)
    const missing = total - counts.reduce((s, c) => s + c, 0)
    for (let k = 0; k < missing; k++) counts[order[k % order.length].i]++
    const area = counts.reduce((s, c, i) => s + c * mix[i].size, 0)
    if (total <= 0 || area <= netArea + 1e-6) return mix.map((u, i) => ({ ...u, count: counts[i] }))
  }
}

/** Homes that need a parking space each (BMA cl. 83). */
export const bigUnitCount = (units: UnitCount[]) =>
  units.reduce((s, u) => s + (u.size >= PARKING.condoBigUnit ? u.count : 0), 0)
