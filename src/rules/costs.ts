/**
 * Construction cost per m² in Bangkok, in baht. Not law, and not a quotation.
 * Source: Thai Valuers Association, standard building prices 2026-2027 (B.E. 2569-2570), October 2026,
 * items 507 (office), 517 (parking above ground) and 528 (condo). Lowest and highest published level.
 * The prices include materials, labour, building systems, contractor profit and VAT.
 * They do not include lifts and furniture.
 */
import type { BuildingType } from './types'

export type Range = { low: number; high: number }
type Band = { upTo: number } & Range

export const COST_SOURCE = {
  name: 'Thai Valuers Association, standard building prices 2026–2027',
  date: 'October 2026',
  url: 'https://vat.or.th/',
} as const

const USE: Record<BuildingType, Band[]> = {
  condo: [
    { upTo: 8, low: 15_200, high: 20_300 },
    { upTo: 20, low: 16_800, high: 23_600 },
    { upTo: 40, low: 22_500, high: 31_500 },
    { upTo: 60, low: 40_400, high: 47_700 },
  ],
  office: [
    { upTo: 7, low: 22_500, high: 29_700 },
    { upTo: 15, low: 24_900, high: 32_700 },
    { upTo: 25, low: 27_200, high: 36_000 },
    { upTo: 40, low: 33_100, high: 43_700 },
    { upTo: 60, low: 47_700, high: 55_000 },
  ],
}
const PARKING_FLOORS: Band[] = [
  { upTo: 5, low: 11_600, high: 15_100 },
  { upTo: 10, low: 14_000, high: 18_200 },
]

const pick = (bands: Band[], floors: number): Range | null => {
  const b = bands.find((x) => floors <= x.upTo)
  return b ? { low: b.low, high: b.high } : null
}

/** Rate for the use floors. Taller buildings cost more per m². null: the list has no price. */
export const floorRate = (type: BuildingType, floors: number) => pick(USE[type], floors)
export const parkingRate = (parkingFloors: number) => pick(PARKING_FLOORS, parkingFloors)
