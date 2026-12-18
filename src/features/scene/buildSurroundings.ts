/**
 * Surroundings in a miniature city style.
 * Only the building outlines, the heights and the road lines come from the map data.
 * The colours, windows, roofs, road markings and trees are decoration.
 */
import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { centroid, pointInRing } from '../../geometry/measure'
import type { Poly, Pt, Ring } from '../../rules/types'
import { strip } from './buildMeshes'
import { facadeMaterial, flatRoof, noise, pitchedRoof, roofBox, signedArea, STOREY, walls } from './cityStyle'

export type ContextData = {
  buildings: { height: number; poly: Poly }[]
  /** Buildings on the plot: shown as outlines, never as solid blocks. */
  removed: { height: number; poly: Poly }[]
  roads: { width: number; line: Pt[] }[]
  /** The user's plot. No tree comes near it. */
  plot: Ring
}

// Warm model-city colours (after the vgpu modular-city palette): mostly ivory and sand, with
// terracotta, ochre, rose and sage accents. No blue, so the design stays the strongest colour.
// Large walls show a colour strongly, so the accents are lighter than the vgpu swatches.
const WALLS = [0xefe5cf, 0xe0c9a0, 0xf1ece2, 0xe8d5b0, 0xefe5cf, 0xdfa999, 0xbccaa6, 0xe3bb78, 0xd4896a, 0xe6dccb]
const ROOFS = [0xb5532f, 0xc4643a, 0xa84a2c, 0xbd5a34]
const FLAT_ROOF = 0xcfc8bb
const LEAVES = [0x6f8f4e, 0x5f8248, 0x7f9a55, 0x58773f]

let shared: ReturnType<typeof makeMaterials> | null = null
function makeMaterials() {
  return {
    wall: facadeMaterial(),
    solid: new THREE.MeshLambertMaterial({ vertexColors: true }),
    road: new THREE.MeshLambertMaterial({ color: 0x7d7a76 }), // asphalt
    marking: new THREE.MeshLambertMaterial({ color: 0xf0d98c }), // yellow centre dashes
    ground: new THREE.MeshLambertMaterial({ color: 0xe4ded5 }),
    leaf: new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }),
  }
}

/** What a click on an existing building shows. */
export type BuildingInfo = { height: number; guessed: boolean; area: number; poly: Poly }

/** A merged mesh of many buildings: the first vertex of each part, and the building of that part. */
export type PartIndex = { starts: number[]; owners: BuildingInfo[] }

/** The building of a vertex in a merged mesh (parts are in order, so a binary search finds it). */
export function ownerOf(index: PartIndex, vertex: number): BuildingInfo | null {
  let lo = 0, hi = index.starts.length - 1
  if (hi < 0 || vertex < 0) return null
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (index.starts[mid] <= vertex) lo = mid
    else hi = mid - 1
  }
  return index.owners[lo] ?? null
}

function mesh(parts: THREE.BufferGeometry[], material: THREE.Material, tip: string, shadows: { cast: boolean; receive: boolean }, owners?: BuildingInfo[]): THREE.Mesh[] {
  if (!parts.length) return []
  // Note the first vertex of each part before the merge, so that a click can find its building.
  const starts: number[] = []
  let count = 0
  for (const p of parts) {
    starts.push(count)
    count += p.getAttribute('position').count
  }
  const geometry = mergeGeometries(parts)
  parts.forEach((p) => p.dispose())
  const m = new THREE.Mesh(geometry, material)
  m.userData = owners ? { tip, parts: { starts, owners } satisfies PartIndex } : { tip }
  m.castShadow = shadows.cast
  m.receiveShadow = shadows.receive
  return [m]
}

const distanceTo = (p: Pt, a: Pt, b: Pt) => {
  const dx = b.x - a.x, dy = b.y - a.y
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t)
}

/** Places for trees: beside the roads, not on a building, a road or near the plot. */
function treePlaces(data: ContextData): Pt[] {
  const places: Pt[] = []
  const { plot } = data
  const nearPlot = (p: Pt) => plot.length > 2 && (pointInRing(p, plot) || plot.some((a, i) => distanceTo(p, a, plot[(i + 1) % plot.length]) < 16))
  const onRoad = (p: Pt) => data.roads.some((r) => r.line.slice(1).some((b, i) => distanceTo(p, r.line[i], b) < r.width / 2 + 1))
  for (const road of data.roads) {
    for (let i = 1; i < road.line.length && places.length < 500; i++) {
      const a = road.line[i - 1], b = road.line[i]
      const length = Math.hypot(b.x - a.x, b.y - a.y)
      for (let along = 6; along < length; along += 14) {
        const x = a.x + ((b.x - a.x) * along) / length, y = a.y + ((b.y - a.y) * along) / length
        const off = (noise(x, y) > 0.5 ? 1 : -1) * (road.width / 2 + 2.2)
        const p = { x: x - ((b.y - a.y) / length) * off, y: y + ((b.x - a.x) / length) * off }
        if (Math.hypot(p.x, p.y) > 300 || noise(y, x) < 0.35) continue
        if (nearPlot(p) || onRoad(p) || data.buildings.some((q) => pointInRing(p, q.poly.outer))) continue
        places.push(p)
      }
    }
  }
  return places
}

function trees(places: Pt[], material: THREE.Material): THREE.Object3D[] {
  if (!places.length) return []
  const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.7, 0), material, places.length)
  const matrix = new THREE.Matrix4()
  const colour = new THREE.Color()
  places.forEach((p, i) => {
    const size = 0.8 + noise(p.x, p.y) * 0.7
    matrix.makeScale(size, size, size).setPosition(p.x, 1.9 * size, -p.y)
    crowns.setMatrixAt(i, matrix)
    crowns.setColorAt(i, colour.setHex(LEAVES[i % LEAVES.length]))
  })
  crowns.castShadow = true
  crowns.userData = { tip: 'Tree for illustration only. It is not from the map data.' }
  return [crowns]
}

function markings(roads: ContextData['roads']): THREE.BufferGeometry[] {
  const dashes: THREE.BufferGeometry[] = []
  for (const r of roads) {
    if (r.width < 6) continue
    for (let i = 1; i < r.line.length; i++) {
      const a = r.line[i - 1], b = r.line[i]
      const length = Math.hypot(b.x - a.x, b.y - a.y)
      const at = (d: number) => ({ x: a.x + ((b.x - a.x) * d) / length, y: a.y + ((b.y - a.y) * d) / length })
      for (let along = 1; along + 3 < length; along += 8) dashes.push(strip(at(along), at(along + 3), 0.35, 0, -0.1))
    }
  }
  return dashes
}

/**
 * The map tiles give 5 m to a building with no height data, and the loader uses 6 m when the value is missing.
 * Most buildings in Bangkok have one of these values.
 */
const isPlaceholder = (height: number) => height === 5 || height === 6

/**
 * An invented height for a building with no height data, like a model city:
 * a small footprint gets a low house, a large footprint gets a taller block, and a few become towers.
 * Not data. The hover text says so.
 */
function illustrativeHeight(area: number, a: number, b: number): number {
  const storeys =
    area < 120 ? 2 + Math.floor(a * 2) // 2 to 3: shophouses and houses
    : area < 400 ? 3 + Math.floor(a * 4) // 3 to 6
    : area < 1500 ? 4 + Math.floor(a * 7) + (b > 0.85 ? 8 : 0) // 4 to 10, some to 18
    : 6 + Math.floor(a * 10) + (b > 0.7 ? 12 : 0) // 6 to 15, some to 27
  return storeys * STOREY
}

/**
 * The map data sometimes has a building twice, or a part drawn over the whole.
 * Walls in the same place flicker, so keep the larger shape and drop one whose centre is inside it.
 */
function withoutOverlaps(buildings: ContextData['buildings']): ContextData['buildings'] {
  const sorted = buildings
    .map((b) => {
      const xs = b.poly.outer.map((p) => p.x), ys = b.poly.outer.map((p) => p.y)
      return { b, area: Math.abs(signedArea(b.poly.outer)), at: centroid(b.poly.outer), box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }
    })
    .sort((a, b) => b.area - a.area)
  const kept: typeof sorted = []
  for (const x of sorted) {
    const inside = kept.some((k) => x.at.x >= k.box[0] && x.at.x <= k.box[2] && x.at.y >= k.box[1] && x.at.y <= k.box[3] && pointInRing(x.at, k.b.poly.outer))
    if (!inside) kept.push(x)
  }
  return kept.map((k) => k.b)
}

/** The outlines of the buildings that the design replaces, with a faint fill. */
export function buildRemoved(buildings: ContextData['buildings']): THREE.Object3D[] {
  if (!buildings.length) return []
  const points: number[] = []
  const faces: THREE.BufferGeometry[] = []
  const none = new THREE.Color(0xffffff)
  for (const b of buildings) {
    const { outer } = b.poly
    const at = centroid(outer)
    // The same height as a solid building would have.
    const height = isPlaceholder(b.height) ? illustrativeHeight(Math.abs(signedArea(outer)), noise(at.x, at.y), noise(at.y, at.x)) : b.height
    outer.forEach((p, i) => {
      const q = outer[(i + 1) % outer.length]
      points.push(p.x, 0.1, -p.y, q.x, 0.1, -q.y, p.x, height, -p.y, q.x, height, -q.y, p.x, 0.1, -p.y, p.x, height, -p.y)
    })
    faces.push(walls(b.poly, 0, height, none))
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  const lines = new THREE.LineSegments(geometry, (removedLook ??= makeRemovedLook()).line)
  return [...mesh(faces, removedLook.face, 'Existing building on the plot. The design assumes that it is removed.', { cast: false, receive: false }), lines]
}
let removedLook: ReturnType<typeof makeRemovedLook> | null = null
const makeRemovedLook = () => ({
  line: new THREE.LineBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.75 }),
  face: new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide }),
})

export function buildContext(data: ContextData): THREE.Object3D[] {
  const m = (shared ??= makeMaterials())
  const colour = new THREE.Color()

  // Two sets, so that the hover text can say where the height comes from.
  // The owner lists keep the building of each wall and roof part, in the same order.
  const empty = () => ({ walls: [] as THREE.BufferGeometry[], roofs: [] as THREE.BufferGeometry[], wallOwners: [] as BuildingInfo[], roofOwners: [] as BuildingInfo[] })
  const measured = empty()
  const invented = empty()

  for (const building of withoutOverlaps(data.buildings)) {
    const { poly } = building
    const at = centroid(poly.outer)
    const area = Math.abs(signedArea(poly.outer))
    const pick = noise(at.x, at.y)
    const guessed = isPlaceholder(building.height)
    const height = guessed ? illustrativeHeight(area, pick, noise(at.y, at.x)) : building.height
    const set = guessed ? invented : measured
    const info: BuildingInfo = { height, guessed, area, poly }
    const roof = (g: THREE.BufferGeometry) => {
      set.roofs.push(g)
      set.roofOwners.push(info)
    }
    set.walls.push(walls(poly, 0, height, colour.setHex(WALLS[Math.floor(pick * WALLS.length)])))
    set.wallOwners.push(info)
    if (height <= 9 && poly.outer.length === 4 && !poly.holes.length && area < 220) {
      roof(pitchedRoof(poly.outer, height, colour.setHex(ROOFS[Math.floor(pick * ROOFS.length)])))
      continue
    }
    roof(flatRoof(poly, height, colour.setHex(FLAT_ROOF)))
    if (area > 90 && pointInRing(at, poly.outer)) roof(roofBox(at, height, colour.setHex(0x8e8a82)))
  }

  const roads = data.roads.flatMap((r) => r.line.slice(1).map((b, i) => strip(r.line[i], b, r.width, 0, -0.15)))

  const ground = new THREE.Mesh(new THREE.CircleGeometry(320, 64).rotateX(-Math.PI / 2), m.ground)
  ground.position.y = -0.4
  ground.receiveShadow = true
  ground.userData = { tip: 'Ground around the plot' }

  const fromMap = 'Existing building. Outline and height from OpenStreetMap. Colour, windows and roof are illustrative.'
  const madeUp = 'Existing building. Outline from OpenStreetMap. The map has no height for it: the height shown is invented for illustration, from the size of the building.'
  return [
    ground,
    ...mesh(measured.walls, m.wall, fromMap, { cast: true, receive: true }, measured.wallOwners),
    ...mesh(measured.roofs, m.solid, fromMap, { cast: true, receive: true }, measured.roofOwners),
    ...mesh(invented.walls, m.wall, madeUp, { cast: true, receive: true }, invented.wallOwners),
    ...mesh(invented.roofs, m.solid, madeUp, { cast: true, receive: true }, invented.roofOwners),
    ...mesh(roads, m.road, 'Existing road (OpenStreetMap; width is an estimate)', { cast: false, receive: true }),
    ...mesh(markings(data.roads), m.marking, 'Road marking for illustration only', { cast: false, receive: true }),
    ...trees(treePlaces(data), m.leaf),
  ]
}
