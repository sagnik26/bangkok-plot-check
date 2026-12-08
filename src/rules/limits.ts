import { LARGE, PARKING, ROAD_SETBACK, SIDE_SETBACK } from './yor9'
import type { BuildingType } from './types'

/** Required distance from the road boundary for road width w. */
export function roadSetback(w: number): number {
  if (w < ROAD_SETBACK.narrowBelow) return Math.max(0, ROAD_SETBACK.fromCentreline - w / 2)
  if (w <= ROAD_SETBACK.wideAbove) return w * ROAD_SETBACK.share
  return ROAD_SETBACK.wide
}

/**
 * Setback of one plot edge for one floor.
 * roadWidth = null for a boundary with other land.
 */
export function edgeSetback(roadWidth: number | null, top: number, floorNo: number, large: boolean): number {
  const base = large ? LARGE.setback : 0
  if (roadWidth !== null) {
    // BMA cl. 49: height <= 2 x distance to the far side of the road.
    return Math.max(roadSetback(roadWidth), top / 2 - roadWidth, base)
  }
  const high = floorNo > SIDE_SETBACK.lowMaxFloor || top > SIDE_SETBACK.lowMaxHeight
  return Math.max(high ? SIDE_SETBACK.high : SIDE_SETBACK.low, base)
}

export function isLargeBuilding(gfa: number, height: number): boolean {
  return gfa > PARKING.largeBuildingArea || (height >= PARKING.largeBuildingTall && gfa > PARKING.largeBuildingTallArea)
}

export function requiredSpaces(type: BuildingType, bigUnits: boolean, gfa: number, usable: number, height: number): number {
  let use = 0
  // BMA cl. 83 counts the office rooms only. We use the area without parking floors.
  // It still includes toilets and lifts, which the law leaves out: on the safe side.
  if (type === 'office') use = usable >= PARKING.officeMinArea ? Math.ceil(usable / PARKING.officePerArea) : 0
  else if (bigUnits) use = Math.floor(usable / PARKING.condoBigUnit)
  const byArea = isLargeBuilding(gfa, height) ? Math.ceil(gfa / PARKING.largePerArea) : 0
  return Math.max(use, byArea)
}
