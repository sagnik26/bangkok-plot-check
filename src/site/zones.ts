import raw from '../../constants/data/yor9-zones.geojson?raw'
import { overlap, pathsArea, plotPaths, toPolys, unionAll } from '../geometry/clip'
import { makeFrame, toLngLat, toLocal } from '../geometry/project'
import { centroid, pointSegment, ringArea } from '../geometry/measure'
import type { LngLat } from '../rules/types'

type Zone = { name: string; polygons: LngLat[][][]; box: [number, number, number, number] }

export const zonesGeoJson = JSON.parse(raw) as GeoJSON.FeatureCollection

const thaiDigits = (s: string) => s.replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50))

const zones: Zone[] = zonesGeoJson.features.map((f) => {
  const g = f.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon
  const polygons = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates) as LngLat[][][]
  const pts = polygons.flatMap((p) => p[0])
  const lng = pts.map((p) => p[0]), lat = pts.map((p) => p[1])
  return {
    name: thaiDigits(String(f.properties?.LUP_SUBZON ?? 'ย.9')),
    polygons,
    box: [Math.min(...lng), Math.min(...lat), Math.max(...lng), Math.max(...lat)],
  }
})

export type ZoneStatus =
  | { status: 'inside'; name: string }
  | { status: 'partial'; name: string }
  | { status: 'outside'; nearest: LngLat }

/** The parts of the plot that lie in each nearby ย.9 area, largest first, in local metres. */
function overlapWithZones(ring: LngLat[]) {
  const frame = makeFrame(ring)
  const plot = ring.map((p) => toLocal(frame, p))
  const lng = ring.map((p) => p[0]), lat = ring.map((p) => p[1])
  const near = zones.filter(
    (z) => z.box[0] <= Math.max(...lng) && z.box[2] >= Math.min(...lng) && z.box[1] <= Math.max(...lat) && z.box[3] >= Math.min(...lat),
  )
  const paths = plotPaths(plot)
  const hits = near
    .map((z) => {
      const shape = z.polygons.flatMap((rings) =>
        rings.flatMap((r, i) => {
          const path = plotPaths(r.slice(0, -1).map((p) => toLocal(frame, p)))[0]
          return [i === 0 ? path : path.reverse()]
        }),
      )
      return { name: z.name, shape: overlap(paths, unionAll(shape)) }
    })
    .filter((h) => pathsArea(h.shape) > 0.5)
    .sort((a, b) => pathsArea(b.shape) - pathsArea(a.shape))
  return { frame, plot, hits }
}

/** Is the whole plot inside zone ย.9? */
export function zoneCheck(ring: LngLat[]): ZoneStatus {
  const { plot, hits } = overlapWithZones(ring)
  if (hits.length) {
    const covered = pathsArea(unionAll(hits.flatMap((h) => h.shape)))
    const full = covered >= ringArea(plot) * 0.995
    return { status: full ? 'inside' : 'partial', name: hits[0].name }
  }
  return { status: 'outside', nearest: nearestZonePoint(ring) }
}

/** The largest piece of the plot that is inside one ย.9 area, or null. Holes are dropped. */
export function insidePart(ring: LngLat[]): LngLat[] | null {
  const { frame, hits } = overlapWithZones(ring)
  const piece = hits.length ? toPolys(hits[0].shape)[0] : undefined
  return piece ? piece.outer.map((p) => toLngLat(frame, p)) : null
}

/** A point just inside the closest ย.9 area. */
function nearestZonePoint(ring: LngLat[]): LngLat {
  const frame = makeFrame(ring)
  const here = centroid(ring.map((p) => toLocal(frame, p)))
  let best = { d: Infinity, point: here, inside: here }
  for (const z of zones)
    for (const rings of z.polygons) {
      const outer = rings[0].map((p) => toLocal(frame, p))
      const middle = centroid(outer)
      for (let i = 1; i < outer.length; i++) {
        const d = pointSegment(here, outer[i - 1], outer[i])
        if (d < best.d) best = { d, point: outer[i], inside: middle }
      }
    }
  const dx = best.inside.x - best.point.x, dy = best.inside.y - best.point.y
  const len = Math.hypot(dx, dy) || 1
  const step = Math.min(80, len)
  return toLngLat(frame, { x: best.point.x + (dx / len) * step, y: best.point.y + (dy / len) * step })
}
