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
const SKIP_ROADS = new Set(['path', 'ferry', 'pier', 'transit', 'bridge', 'rail'])

const tileX = (lng: number) => Math.floor(((lng + 180) / 360) * 2 ** ZOOM)
const tileY = (lat: number) => Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** ZOOM)

let template: Promise<string> | null = null
const tiles = new Map<string, Promise<ArrayBuffer>>()

async function get(url: string): Promise<Response> {
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) })
  if (!response.ok) throw new Error(`${response.status}`)
  return response
}

export async function loadSurroundings([lng, lat]: LngLat): Promise<Surroundings> {
  template ??= get(TILEJSON).then((r) => r.json()).then((j) => j.tiles[0] as string)
  template.catch(() => (template = null))
  const url = await template

  const kx = 111320 * Math.cos((lat * Math.PI) / 180), ky = 110574
  const dLng = RADIUS / kx, dLat = RADIUS / ky
  const near = ([x, y]: LngLat) => Math.hypot((x - lng) * kx, (y - lat) * ky) < RADIUS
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
            for (const line of lines as LngLat[][]) if (line.some(near)) out.roads.push({ kind, line })
          }
        }),
      )
    }
  await Promise.all(jobs)
  return out
}
