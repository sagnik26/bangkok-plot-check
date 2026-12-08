import type { LngLat, Pt } from '../rules/types'

export type Frame = { lng: number; lat: number; kx: number; ky: number }

/** Local flat frame in metres, x to the east and y to the north. Good for areas below 1 km. */
export function makeFrame(ring: LngLat[]): Frame {
  const lng = ring.reduce((s, p) => s + p[0], 0) / ring.length
  const lat = ring.reduce((s, p) => s + p[1], 0) / ring.length
  const phi = (lat * Math.PI) / 180
  const ky = 111132.92 - 559.82 * Math.cos(2 * phi) + 1.175 * Math.cos(4 * phi)
  const kx = 111412.84 * Math.cos(phi) - 93.5 * Math.cos(3 * phi)
  return { lng, lat, kx, ky }
}

export const toLocal = (f: Frame, [lng, lat]: LngLat): Pt => ({ x: (lng - f.lng) * f.kx, y: (lat - f.lat) * f.ky })
export const toLngLat = (f: Frame, p: Pt): LngLat => [f.lng + p.x / f.kx, f.lat + p.y / f.ky]
