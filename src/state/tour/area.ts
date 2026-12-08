/**
 * The plot that the guide asks the user to draw, and the check of each corner the user clicks.
 * Plain code, no React: tests/guideArea.test.ts checks it.
 */
import { DEMOS } from '../../site/demos'
import { offset, plotPaths, toPolys } from '../../geometry/clip'
import { pointInRing, pointSegment, segmentsCross } from '../../geometry/measure'
import { makeFrame, toLngLat, toLocal } from '../../geometry/project'
import type { LngLat, Pt, RoadEdge } from '../../rules/types'

/** Corners must stay this close to the suggested plot, in metres. */
export const RANGE = 25

const A = DEMOS[0]
/** Example plot A without its small notch: four corners are easy to click. */
const KEEP = [0, 1, 3, 7]
export const SUGGESTED: LngLat[] = KEEP.map((i) => A.ring[i])

/** The road edges of example plot A that are also edges of the suggested plot. */
export const SUGGESTED_ROADS: RoadEdge[] = A.roads.flatMap((r) => {
  const from = KEEP.indexOf(r.edge)
  const to = KEEP.indexOf((r.edge + 1) % A.ring.length)
  return from >= 0 && to === (from + 1) % KEEP.length ? [{ edge: from, width: r.width }] : []
})

const frame = makeFrame(SUGGESTED)
const local = SUGGESTED.map((p) => toLocal(frame, p))

/** The outline of the allowed range: the suggested plot plus RANGE metres. */
export const RANGE_RING: LngLat[] = toPolys(offset(plotPaths(local), RANGE))[0].outer.map((p) => toLngLat(frame, p))

/** Distance in metres from the suggested plot. 0 inside it. */
function distance(p: Pt): number {
  if (pointInRing(p, local)) return 0
  return Math.min(...local.map((a, i) => pointSegment(p, a, local[(i + 1) % local.length])))
}

/** The new line from the last corner to p crosses an earlier line of the drawing. */
function crosses(drawing: Pt[], p: Pt): boolean {
  const last = drawing.at(-1)
  if (!last) return false
  for (let i = 0; i < drawing.length - 2; i++) if (segmentsCross(drawing[i], drawing[i + 1], last, p)) return true
  return false
}

export type CornerCheck = { point: LngLat; warning: string | null }

/** Check one corner that the user clicks. A corner that cannot be used moves to a free corner of the suggested plot. */
export function checkCorner(drawing: LngLat[], p: LngLat): CornerCheck {
  const done = drawing.map((q) => toLocal(frame, q))
  const at = toLocal(frame, p)
  const n = drawing.length + 1
  const away = distance(at)
  const reason =
    away > RANGE
      ? `Corner ${n} is ${Math.round(away)} m from the green plot. Keep each corner within ${RANGE} m of it, so that the plot stays in zone ย.9 and next to the roads.`
      : crosses(done, at)
        ? `The line to corner ${n} crosses an earlier line. A plot outline cannot cross itself.`
        : null
  if (!reason) return { point: p, warning: null }

  const used = (q: Pt) => done.some((d) => Math.hypot(d.x - q.x, d.y - q.y) < 1)
  // First choice: the corner that the guide asked for. It keeps the numbers in order.
  const asked = drawing.length % local.length
  if (!used(local[asked]) && !crosses(done, local[asked]))
    return { point: SUGGESTED[asked], warning: `${reason} We moved it to corner ${asked + 1} of the green plot.` }
  const free = local
    .map((q, i) => ({ q, i, d: Math.hypot(q.x - at.x, q.y - at.y) }))
    .filter((c) => !used(c.q))
    .sort((a, b) => a.d - b.d)
  const pick = free.find((c) => !crosses(done, c.q)) ?? free[0]
  if (!pick) return { point: p, warning: `${reason} Click the first corner to finish the plot.` }
  return { point: SUGGESTED[pick.i], warning: `${reason} We moved it to corner ${pick.i + 1} of the green plot.` }
}
