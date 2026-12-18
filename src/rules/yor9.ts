/**
 * Every legal figure that the tool uses, with its source.
 * 2013 = Bangkok Comprehensive Plan B.E. 2556. BMA = building control ordinance B.E. 2544.
 * MR33 / MR55 = Ministerial Regulations under the Building Control Act.
 */
export const YOR9 = {
  far: 7, // 2013 cl. 16
  osr: 0.045, // 2013 cl. 16: open space / total floor area
  plantedShare: 0.5, // 2013 cl. 16
  officeAreaLimit: 10_000, // 2013 cl. 16(10)
  officeRoadWidth: 16,
  stationDistance: 500,
} as const

export const OPEN_SPACE_SHARE = {
  condo: 0.3, // BMA cl. 52(1), MR55 cl. 33(1), MR33 cl. 6(1)
  office: 0.1, // BMA cl. 52(2), MR55 cl. 33(2), MR33 cl. 6(2)
} as const

export const ROAD_SETBACK = {
  narrowBelow: 10,
  fromCentreline: 6, // BMA cl. 50(1)
  wideAbove: 20,
  share: 0.1, // BMA cl. 50(2)
  wide: 2, // BMA cl. 50(3)
} as const

export const SIDE_SETBACK = {
  low: 2, // BMA cl. 54: floors 1-2 and up to 9 m
  high: 3, // BMA cl. 54: floor 3+ or above 9 m
  lowMaxHeight: 9,
  lowMaxFloor: 2,
} as const

export const LARGE = {
  height: 23, // high-rise, MR33 cl. 1
  area: 10_000, // extra-large, MR33 cl. 1
  setback: 6, // MR33 cl. 4 (and fire road, cl. 3)
  frontage: 12, // MR33 cl. 2
  road: 10,
  bigArea: 30_000,
  bigRoad: 18,
  access: 12,
} as const

export const PARKING = {
  condoBigUnit: 60, // BMA cl. 83: 1 space for each unit of 60 m² or more
  officePerArea: 60, // BMA cl. 84(6): 1 space per 60 m² of office area
  officeMinArea: 300, // BMA cl. 83(6): only offices with 300 m² or more of office rooms
  largePerArea: 120, // large building: 1 space per 120 m²
  largeBuildingArea: 2000, // MR55 cl. 1
  largeBuildingTall: 15,
  largeBuildingTallArea: 1000,
} as const

export const FRONT_SIDE = { share: 1 / 8, distance: 20 } as const // BMA cl. 53
export const WIDE_ROAD = 80 // BMA cl. 49 exception, not applied

export const DEFAULT_ASSUMPTIONS = {
  condoFloor: 3.0,
  officeFloor: 3.8,
  parkingFloor: 3.0,
  parkingSpaceArea: 30,
  minWidth: 8,
  // Average space efficiency of high-rise buildings in Shanghai: 75% (Tampere University, January 2026).
  // Not Bangkok data, so this is our assumption. The user can change both values.
  officeShare: 75,
  condoShare: 75,
}

export const MIN_UNIT_SIZE = 20 // m², MR55 cl. 19

/** Estimate of the ground that can be planted. These widths are assumptions about the layout. */
export const PLANTING = {
  way: 6, // m, car way from a road to the building: BMA cl. 88 (two-way entrance)
  minWidth: 1, // m, a narrower strip is not counted
} as const

/** Smallest floor plate that a design uses (assumption): room for a core and rooms. */
export const MIN_PLATE = { low: 150, large: 400 }
/** Footprint of "More open space" as a share of the Maximum area footprint. */
export const OPEN_DESIGN_SHARE = 0.6
/** Footprint of the tower as a share of the plot area. */
export const TOWER_PLATE_SHARE = 0.35
