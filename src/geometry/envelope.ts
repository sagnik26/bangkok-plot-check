import { LARGE } from '../rules/yor9'
import type { EnvelopeCase, Floor } from '../rules/types'
import { pathsArea, toPolys } from './clip'
import { floorShape, setbacks, type Site } from './floorPolygon'

export const MAX_FLOORS = 100
/** Floors smaller than this are not useful. */
export const MIN_FLOOR_AREA = 64

/** The allowed space as stacked floors. A low building must stay below 23 m. */
export function envelope(site: Site, floorHeight: number, large: boolean): EnvelopeCase {
  const floors: Floor[] = []
  let last = { key: '', shape: floorShape(site, floorHeight, 1, large) }
  for (let n = 1; n <= MAX_FLOORS; n++) {
    const top = n * floorHeight
    if (!large && top >= LARGE.height) break
    const key = setbacks(site, top, n, large).join()
    if (key !== last.key) last = { key, shape: floorShape(site, top, n, large) }
    const shape = last.shape
    const area = pathsArea(shape)
    if (area < MIN_FLOOR_AREA) break
    floors.push({ index: n, bottom: top - floorHeight, top, parking: false, polys: toPolys(shape), area })
  }
  return { large, floors }
}
