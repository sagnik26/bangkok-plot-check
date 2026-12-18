/** Where a message can sit on the map without hiding a corner of the plot. Plain geometry. */
import type { LngLat } from '../../rules/types'

export type Box = { left: number; top: number; width: number; height: number }
export type Screen = { width: number; height: number; left: number; right: number; bottom: number }

/** Space around a corner dot that stays free, so that a finger or a mouse can reach it. */
const CLEAR = 16

export const hits = (b: Box, points: { x: number; y: number }[]) =>
  points.some((p) => p.x > b.left - CLEAR && p.x < b.left + b.width + CLEAR && p.y > b.top - CLEAR && p.y < b.top + b.height + CLEAR)

export const project = (map: { project: (p: LngLat) => { x: number; y: number } }, points: LngLat[]) => points.map((p) => map.project(p))

const GAP = 12
const ABOVE = 46 // above the scale and the attribution
const BELOW = 42 // below the zone key

/** The first free place: bottom or top, in the middle or at a side. null if each place hides a corner. */
export function freePlace(size: { width: number; height: number }, screen: Screen, corners: { x: number; y: number }[]): Box | null {
  const from = screen.left + GAP, to = screen.width - screen.right - GAP - size.width
  const middle = Math.max(GAP, (from + to) / 2)
  const low = screen.height - screen.bottom - ABOVE - size.height
  const places = [[middle, low], [middle, BELOW], [from, low], [to, low], [from, BELOW], [to, BELOW]]
  for (const [left, top] of places) {
    if (left < 0 || top < 0 || left + size.width > screen.width) continue
    const box = { left, top, ...size }
    if (!hits(box, corners)) return box
  }
  return null
}

/** The place at the bottom, for a card that the user opened. */
export const lowPlace = (size: { width: number; height: number }, screen: Screen): Box => ({
  left: Math.max(GAP, (screen.left + screen.width - screen.right - size.width) / 2),
  top: Math.max(0, screen.height - screen.bottom - ABOVE - size.height),
  ...size,
})
