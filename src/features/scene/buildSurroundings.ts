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

export type ContextData = {
  buildings: { height: number; poly: Poly }[]
  roads: { width: number; line: Pt[] }[]
  /** The user's plot. No tree comes near it. */
  plot: Ring
}

// Soft colours, so that the blue design stays the strongest colour in the view.
const WALLS = [0xf1ece2, 0xe8ddc9, 0xdcd6cc, 0xcfd9d2, 0xe6c9b6, 0xf4f1ea]
const ROOFS = [0xd98a5f, 0xcf7a52, 0xdd9c6c]
const FLAT_ROOF = 0xd9d4c9
const LEAVES = [0x86ad6a, 0x9cbd78, 0x739c5e]

const BAY = 3.2 // width of one window bay, m
const STOREY = 3 // m

function windowTexture(): THREE.Texture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const c = canvas.getContext('2d')!
  c.fillStyle = '#fff'
  c.fillRect(0, 0, 64, 64)
  c.fillStyle = '#8fa0ae'
  c.fillRect(18, 16, 28, 32)
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

let shared: ReturnType<typeof makeMaterials> | null = null
function makeMaterials() {
  return {
    wall: new THREE.MeshLambertMaterial({ vertexColors: true, map: windowTexture() }),
    solid: new THREE.MeshLambertMaterial({ vertexColors: true }),
    road: new THREE.MeshLambertMaterial({ color: 0xc9c9c6 }),
    marking: new THREE.MeshLambertMaterial({ color: 0xffffff }),
    ground: new THREE.MeshLambertMaterial({ color: 0xebe8e0 }),
    leaf: new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }),
  }
}

/** The same place always gets the same value from 0 to 1. */
const noise = (x: number, y: number) => {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
  return s - Math.floor(s)
}

const signedArea = (r: Ring) => r.reduce((s, p, i) => s + p.x * r[(i + 1) % r.length].y - r[(i + 1) % r.length].x * p.y, 0) / 2

function geometryOf(position: ArrayLike<number>, colour: THREE.Color, uv?: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from(position), 3))
  const colours = new Float32Array(position.length)
  for (let i = 0; i < colours.length; i += 3) colour.toArray(colours, i)
  g.setAttribute('color', new THREE.BufferAttribute(colours, 3))
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return g
}

function walls(poly: Poly, height: number, colour: THREE.Color): THREE.BufferGeometry {
  const position: number[] = []
  const uv: number[] = []
  const storeys = Math.max(1, Math.round(height / STOREY))
  ;[poly.outer, ...poly.holes].forEach((ring, index) => {
    // Faces look out of the building: outer ring counter-clockwise, holes clockwise.
    const r = signedArea(ring) > 0 === (index === 0) ? ring : [...ring].reverse()
    r.forEach((a, i) => {
      const b = r[(i + 1) % r.length]
      const bays = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / BAY))
      position.push(a.x, 0, -a.y, b.x, 0, -b.y, b.x, height, -b.y, a.x, 0, -a.y, b.x, height, -b.y, a.x, height, -a.y)
      uv.push(0, 0, bays, 0, bays, storeys, 0, 0, bays, storeys, 0, storeys)
    })
  })
  return geometryOf(position, colour, uv)
}

/** Copy the points of a three.js shape and give them one colour. */
function painted(source: THREE.BufferGeometry, colour: THREE.Color): THREE.BufferGeometry {
  const flat = source.index ? source.toNonIndexed() : source
  const g = geometryOf(flat.getAttribute('position').array, colour)
  if (flat !== source) flat.dispose()
  source.dispose()
  return g
}

function flatRoof(poly: Poly, height: number, colour: THREE.Color): THREE.BufferGeometry {
  const vec = (r: Ring) => r.map((p) => new THREE.Vector2(p.x, p.y))
  const shape = new THREE.Shape(vec(poly.outer))
  shape.holes = poly.holes.map((h) => new THREE.Path(vec(h)))
  return painted(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, height, 0), colour)
}

/** Pointed roof for a small house with four corners. */
function pitchedRoof(ring: Ring, height: number, colour: THREE.Color): THREE.BufferGeometry {
  const r = signedArea(ring) > 0 ? ring : [...ring].reverse()
  const top = centroid(r)
  const position = r.flatMap((a, i) => {
    const b = r[(i + 1) % r.length]
    return [a.x, height, -a.y, b.x, height, -b.y, top.x, height + 1.8, -top.y]
  })
  return geometryOf(position, colour)
}

/** Small equipment box on a large flat roof. */
const roofBox = (at: Pt, height: number, colour: THREE.Color) =>
  painted(new THREE.BoxGeometry(2.4, 1.2, 2.4).translate(at.x, height + 0.6, -at.y), colour)

function mesh(parts: THREE.BufferGeometry[], material: THREE.Material, tip: string, shadows: { cast: boolean; receive: boolean }): THREE.Mesh[] {
  if (!parts.length) return []
  const geometry = mergeGeometries(parts)
  parts.forEach((p) => p.dispose())
  const m = new THREE.Mesh(geometry, material)
  m.userData = { tip }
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

export function buildContext(data: ContextData): THREE.Object3D[] {
  const m = (shared ??= makeMaterials())
  const wallParts: THREE.BufferGeometry[] = []
  const roofParts: THREE.BufferGeometry[] = []
  const colour = new THREE.Color()

  for (const { poly, height } of data.buildings) {
    const at = centroid(poly.outer)
    const area = Math.abs(signedArea(poly.outer))
    const pick = noise(at.x, at.y)
    wallParts.push(walls(poly, height, colour.setHex(WALLS[Math.floor(pick * WALLS.length)])))
    if (height <= 9 && poly.outer.length === 4 && !poly.holes.length && area < 220) {
      roofParts.push(pitchedRoof(poly.outer, height, colour.setHex(ROOFS[Math.floor(pick * ROOFS.length)])))
      continue
    }
    roofParts.push(flatRoof(poly, height, colour.setHex(FLAT_ROOF)))
    if (area > 90 && pointInRing(at, poly.outer)) roofParts.push(roofBox(at, height, colour.setHex(0xb9b6ae)))
  }

  const roads = data.roads.flatMap((r) => r.line.slice(1).map((b, i) => strip(r.line[i], b, r.width, 0, -0.15)))

  const ground = new THREE.Mesh(new THREE.CircleGeometry(320, 64).rotateX(-Math.PI / 2), m.ground)
  ground.position.y = -0.4
  ground.receiveShadow = true
  ground.userData = { tip: 'Ground around the plot' }

  const building = 'Existing building. Outline from OpenStreetMap. The height is mostly a placeholder, not measured. Colour, windows and roof are illustrative.'
  return [
    ground,
    ...mesh(wallParts, m.wall, building, { cast: true, receive: true }),
    ...mesh(roofParts, m.solid, building, { cast: true, receive: true }),
    ...mesh(roads, m.road, 'Existing road (OpenStreetMap; width is an estimate)', { cast: false, receive: true }),
    ...mesh(markings(data.roads), m.marking, 'Road marking for illustration only', { cast: false, receive: true }),
    ...trees(treePlaces(data), m.leaf),
  ]
}
