/** Real buildings and roads around the plot, from the vector tiles of the base map (OpenStreetMap data). */
import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import type { LngLat } from '../rules/types'

export type Surroundings = {
  buildings: { height: number; rings: LngLat[][] }[]
  roads: { kind: string; line: LngLat[] }[]
}

const TILEJSON = 'https://tiles.openfreemap.org/planet'
const ZOOM = 14
const RADIUS = 260
/** Space around the corners of a large plot. */
const MARGIN = 80
const SKIP_ROADS = new Set(['path', 'ferry', 'pier', 'transit', 'bridge', 'rail'])

const tileX = (lng: number) => Math.floor(((lng + 180) / 360) * 2 ** ZOOM)
const tileY = (lat: number) => Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** ZOOM)

let template: Promise<string> | null = null
const tiles = new Map<string, Promise<ArrayBuffer>>()

/** Time for one request. The tile server is sometimes slow for a few seconds. */
const TIMEOUT = 20_000
/** Wait before the second try. */
const RETRY_AFTER = 1_500

async function fetchOnce(url: string): Promise<Response> {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) })
  if (!response.ok) throw new Error(`${response.status}`)
  return response
}

/** One request, and one more try if it fails. Then the Retry button is the next step. */
async function get(url: string): Promise<Response> {
  try {
    return await fetchOnce(url)
  } catch {
    await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER))
    return fetchOnce(url)
  }
}

/** Distance from the origin to the segment a-b. */
function originToSegment(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay
  const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(ax + dx * t, ay + dy * t)
}

/** A load radius that covers the plot: 260 m, or more for a large plot. */
export function radiusFor(plot: LngLat[], [lng, lat]: LngLat): number {
  const kx = 111320 * Math.cos((lat * Math.PI) / 180)
  return Math.max(RADIUS, ...plot.map(([x, y]) => Math.hypot((x - lng) * kx, (y - lat) * 110574) + MARGIN))
}

export async function loadSurroundings([lng, lat]: LngLat, radius = RADIUS): Promise<Surroundings> {
  template ??= get(TILEJSON).then((r) => r.json()).then((j) => j.tiles[0] as string)
  template.catch(() => (template = null))
  const url = await template

  const kx = 111320 * Math.cos((lat * Math.PI) / 180), ky = 110574
  const dLng = radius / kx, dLat = radius / ky
  const near = ([x, y]: LngLat) => Math.hypot((x - lng) * kx, (y - lat) * ky) < radius
  // A long road can pass the plot with no point near it, so measure its segments.
  const passes = (line: LngLat[]) =>
    line.some((p, i) => {
      const q = line[Math.min(i + 1, line.length - 1)]
      return originToSegment((p[0] - lng) * kx, (p[1] - lat) * ky, (q[0] - lng) * kx, (q[1] - lat) * ky) < radius
    })
  const out: Surroundings = { buildings: [], roads: [] }

  const jobs: Promise<void>[] = []
  for (let x = tileX(lng - dLng); x <= tileX(lng + dLng); x++)
    for (let y = tileY(lat + dLat); y <= tileY(lat - dLat); y++) {
      const tileUrl = url.replace('{z}', String(ZOOM)).replace('{x}', String(x)).replace('{y}', String(y))
      let data = tiles.get(tileUrl)
      if (!data) {
        data = get(tileUrl).then((r) => r.arrayBuffer())
        tiles.set(tileUrl, data)
        data.catch(() => tiles.delete(tileUrl))
      }
      jobs.push(
        data.then((buffer) => {
          const tile = new VectorTile(new PbfReader(new Uint8Array(buffer)))
          const buildings = tile.layers.building
          for (let i = 0; i < (buildings?.length ?? 0); i++) {
            const feature = buildings.feature(i)
            const g = feature.toGeoJSON(x, y, ZOOM).geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon
            const height = Number(feature.properties.render_height) || 6
            for (const rings of g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
              if ((rings[0] as LngLat[]).some(near)) out.buildings.push({ height, rings: rings as LngLat[][] })
          }
          const roads = tile.layers.transportation
          for (let i = 0; i < (roads?.length ?? 0); i++) {
            const feature = roads.feature(i)
            const kind = String(feature.properties.class)
            if (SKIP_ROADS.has(kind) || feature.properties.brunnel === 'tunnel') continue
            const g = feature.toGeoJSON(x, y, ZOOM).geometry
            const lines = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []
            for (const line of lines as LngLat[][]) if (passes(line)) out.roads.push({ kind, line })
          }
        }),
      )
    }
  await Promise.all(jobs)
  return out
}
