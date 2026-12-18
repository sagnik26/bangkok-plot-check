/**
 * Makes constants/data/open-ground.bin: the ground in zone ย.9 with nothing on it, and the public roads near it.
 * Run: npm i --no-save pmtiles@4.5.0 && node scripts/open-ground.mjs <Overture release, for example 2026-12-16.0>
 * Sources: OpenStreetMap through OpenFreeMap, and Overture Maps buildings (OpenStreetMap, Google, Microsoft).
 */
import { PMTiles } from 'pmtiles'
import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const release = process.argv[2]
if (!release) throw new Error('Give the Overture release.')
const Z = 14
const CELL = 2 // m
const BLOCK = 256 // cells
const ROAD_UNIT = 0.5 // m
/** Same road widths as src/site/roadGuess.ts. */
const WIDTH = { motorway: 30, trunk: 24, primary: 20, secondary: 16, tertiary: 12, minor: 8, service: 6, track: 4 }
const PUBLIC = ['trunk', 'primary', 'secondary', 'tertiary', 'minor']
/** Land where nobody builds a condo or an office. */
const USED_LAND = new Set(['cemetery', 'military', 'railway', 'school', 'university', 'college', 'kindergarten', 'library', 'hospital', 'stadium', 'pitch', 'playground', 'track', 'theme_park', 'zoo', 'bus_station', 'quarry', 'dam'])
const USED_COVER = new Set(['wetland', 'park', 'garden', 'golf_course', 'recreation_ground', 'village_green', 'swamp'])
const USED_POINT = new Set(['place_of_worship', 'school', 'college', 'hospital', 'cemetery', 'park', 'stadium', 'pitch', 'playground', 'swimming', 'swimming_pool', 'golf', 'fuel', 'bus', 'railway'])
const WATERWAY = { river: 15, canal: 6, stream: 3, drain: 2, ditch: 2 } // half width, m

const zones = JSON.parse(readFileSync(new URL('../constants/data/yor9-zones.geojson', import.meta.url))).features
  .flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates))
const all = zones.flatMap((z) => z[0])
const range = (v) => v.reduce(([a, b], x) => [Math.min(a, x), Math.max(b, x)], [Infinity, -Infinity])
const [west, east] = range(all.map((p) => p[0])), [south, north] = range(all.map((p) => p[1]))

// One flat frame for all zones: same numbers as makeFrame() for this centre.
const centre = [(west + east) / 2, (south + north) / 2]
const phi = (centre[1] * Math.PI) / 180
const ky = 111132.92 - 559.82 * Math.cos(2 * phi) + 1.175 * Math.cos(4 * phi)
const kx = 111412.84 * Math.cos(phi) - 93.5 * Math.cos(3 * phi)
const local = (line) => line.map((p) => [(p[0] - centre[0]) * kx, (p[1] - centre[1]) * ky])
const half = [((east - west) / 2) * kx + 50, ((north - south) / 2) * ky + 50]
const cols = Math.ceil((2 * half[0]) / CELL / BLOCK) * BLOCK, rows = Math.ceil((2 * half[1]) / CELL / BLOCK) * BLOCK
const free = new Uint8Array(cols * rows)
const cx = (x) => Math.floor((x + half[0]) / CELL), cy = (y) => Math.floor((y + half[1]) / CELL)

function fill(rings, value) {
  const [y0, y1] = range(rings[0].map((p) => p[1]))
  for (let y = Math.max(0, cy(y0)); y <= Math.min(rows - 1, cy(y1)); y++) {
    const at = (y + 0.5) * CELL - half[1]
    const cuts = []
    for (const r of rings)
      for (let i = 0, j = r.length - 1; i < r.length; j = i++)
        if (r[i][1] > at !== r[j][1] > at) cuts.push(((r[j][0] - r[i][0]) * (at - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0])
    cuts.sort((a, b) => a - b)
    for (let i = 0; i + 1 < cuts.length; i += 2)
      for (let x = Math.max(0, cx(cuts[i])); x <= Math.min(cols - 1, cx(cuts[i + 1])); x++) free[y * cols + x] = value
  }
}
/** Mark the cells within half a width of a line as used. */
function stroke(line, wide) {
  const r = Math.ceil(wide / CELL)
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]]
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / CELL))
    for (let k = 0; k <= steps; k++) {
      const x0 = cx(a[0] + ((b[0] - a[0]) * k) / steps), y0 = cy(a[1] + ((b[1] - a[1]) * k) / steps)
      if (x0 < -r || y0 < -r || x0 >= cols + r || y0 >= rows + r) continue
      for (let y = Math.max(0, y0 - r); y <= Math.min(rows - 1, y0 + r); y++)
        for (let x = Math.max(0, x0 - r); x <= Math.min(cols - 1, x0 + r); x++)
          if (Math.hypot(x - x0, y - y0) * CELL <= wide + CELL / 2) free[y * cols + x] = 0
    }
  }
}
const use = (ring) => {
  if (ring.length < 3) return
  fill([ring], 0)
  stroke([...ring, ring[0]], 0)
}

for (const z of zones) fill(z.map(local), 1)
for (const z of zones) for (const r of z) stroke(local(r), 0)

const tx = (l) => Math.floor(((l + 180) / 360) * 2 ** Z)
const ty = (l) => Math.floor(((1 - Math.asinh(Math.tan((l * Math.PI) / 180)) / Math.PI) / 2) * 2 ** Z)
const tiles = new Set()
for (const z of zones) {
  const [a, b] = range(z[0].map((p) => p[0])), [c, d] = range(z[0].map((p) => p[1])), m = 0.0005
  for (let x = tx(a - m); x <= tx(b + m); x++) for (let y = ty(d + m); y <= ty(c - m); y++) tiles.add(`${x}/${y}`)
}
const osm = await (await fetch('https://tiles.openfreemap.org/planet')).json()
const overture = new PMTiles(`https://tiles.overturemaps.org/${release}/buildings.pmtiles`)

const outers = (g) => (g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map((p) => p[0]) : []).map(local)
const lines = (g) => (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []).map(local)
const roads = [], names = []
let buildings = 0
async function read(key) {
  const [x, y] = key.split('/').map(Number)
  const response = await fetch(osm.tiles[0].replace('{z}', Z).replace('{x}', x).replace('{y}', y))
  if (!response.ok) throw new Error(`Map tile ${key}: ${response.status}`)
  const extra = await overture.getZxy(Z, x, y)
  if (!extra) throw new Error(`No building tile ${key}`)
  const open = (buffer) => new VectorTile(new PbfReader(new Uint8Array(buffer)))
  const each = (tile, layer, f) => {
    const l = tile.layers[layer]
    for (let i = 0; i < (l?.length ?? 0); i++) f(l.feature(i).toGeoJSON(x, y, Z).geometry, l.feature(i).properties)
  }
  const tile = open(await response.arrayBuffer())
  each(open(extra.data), 'building', (g) => (buildings++, outers(g).forEach(use)))
  for (const layer of ['building', 'water', 'park', 'aeroway']) each(tile, layer, (g) => outers(g).forEach(use))
  each(tile, 'landuse', (g, p) => USED_LAND.has(p.class) && outers(g).forEach(use))
  each(tile, 'landcover', (g, p) => (USED_COVER.has(p.class) || USED_COVER.has(p.subclass)) && outers(g).forEach(use))
  each(tile, 'waterway', (g, p) => p.brunnel !== 'tunnel' && lines(g).forEach((l) => stroke(l, WATERWAY[p.class] ?? 3)))
  each(tile, 'poi', (g, p) => g.type === 'Point' && (USED_POINT.has(p.class) || USED_POINT.has(p.subclass)) && stroke(local([g.coordinates, g.coordinates]), 25))
  each(tile, 'transportation', (g, p) => {
    if (p.brunnel === 'tunnel' || p.class === 'ferry' || p.class === 'path') return
    const wide = p.class === 'rail' || p.class === 'transit' ? 12 : (WIDTH[String(p.class).replace(/_construction$/, '')] ?? 4)
    for (const l of lines(g)) {
      stroke(l, wide / 2)
      // A bridge gives no access to the ground below it.
      if (PUBLIC.includes(p.class) && p.brunnel !== 'bridge') roads.push({ kind: p.class, line: l })
    }
  })
  each(tile, 'transportation_name', (g, p) => {
    const name = p['name:en'] || p.name_en || p['name:latin'] || p.name
    if (name) for (const l of lines(g)) names.push({ name, line: l })
  })
}
const queue = [...tiles]
await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await read(queue.pop()) }))

const toSegment = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}
// Name segments by place, so that each road segment looks only at its neighbours.
const CELLS = 100
const near = new Map()
for (const n of names)
  for (let i = 0; i + 1 < n.line.length; i++) {
    const [a, b] = [n.line[i], n.line[i + 1]]
    for (let x = Math.floor((Math.min(a[0], b[0]) - 8) / CELLS); x <= Math.floor((Math.max(a[0], b[0]) + 8) / CELLS); x++)
      for (let y = Math.floor((Math.min(a[1], b[1]) - 8) / CELLS); y <= Math.floor((Math.max(a[1], b[1]) + 8) / CELLS); y++) {
        const k = `${x},${y}`
        if (!near.has(k)) near.set(k, [])
        near.get(k).push([n.name, a, b])
      }
  }
const nameAt = (p) => {
  let best = null, d = 4
  for (const [name, a, b] of near.get(`${Math.floor(p[0] / CELLS)},${Math.floor(p[1] / CELLS)}`) ?? []) {
    const e = toSegment(p, a, b)
    if (e < d) {
      d = e
      best = name
    }
  }
  return best
}

const free40 = (p) => {
  const x0 = cx(p[0]), y0 = cy(p[1])
  for (let y = y0 - 20; y <= y0 + 20; y += 2) for (let x = x0 - 20; x <= x0 + 20; x += 2) if (x >= 0 && y >= 0 && x < cols && y < rows && free[y * cols + x]) return true
  return false
}
const table = [], place = new Map(), segments = [], seen = new Set()
for (const { kind, line } of roads)
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]]
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    if (![a, mid, b].some(free40)) continue
    const row = [...a, ...b].map((v) => Math.round(v / ROAD_UNIT))
    const key = row.join()
    if (seen.has(key) || (row[0] === row[2] && row[1] === row[3])) continue
    seen.add(key)
    const name = nameAt(mid)
    if (name && !place.has(name)) place.set(name, table.push(name) - 1)
    segments.push([...row, PUBLIC.indexOf(kind), name ? place.get(name) : -1])
  }

const blocks = [], bits = []
for (let by = 0; by < rows / BLOCK; by++)
  for (let bx = 0; bx < cols / BLOCK; bx++) {
    const b = new Uint8Array((BLOCK * BLOCK) / 8)
    let any = false
    for (let y = 0; y < BLOCK; y++)
      for (let x = 0; x < BLOCK; x++)
        if (free[(by * BLOCK + y) * cols + bx * BLOCK + x]) {
          b[(y * BLOCK + x) >> 3] |= 1 << (x & 7)
          any = true
        }
    if (!any) continue
    blocks.push([bx, by])
    bits.push(Buffer.from(b))
  }
const header = Buffer.from(JSON.stringify({
  overture: release, made: new Date().toISOString().slice(0, 10),
  frame: { lng: centre[0], lat: centre[1], kx, ky }, half, cell: CELL, block: BLOCK, blocks, unit: ROAD_UNIT, kinds: PUBLIC, names: table, segments: segments.length,
}))
const size = Buffer.alloc(4)
size.writeUInt32LE(header.length)
const file = gzipSync(Buffer.concat([size, header, ...bits, Buffer.from(new Int16Array(segments.flat()).buffer)]), { level: 9 })
writeFileSync(new URL('../constants/data/open-ground.bin', import.meta.url), file)
console.log({ tiles: tiles.size, buildings, blocks: blocks.length, segments: segments.length, names: table.length, freeKm2: (free.reduce((s, v) => s + v, 0) * CELL * CELL) / 1e6, kB: Math.round(file.length / 1024) })
