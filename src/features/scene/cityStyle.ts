/**
 * Shared look of the 3D city: walls with windows, flat roofs and roof boxes.
 * Used by the surroundings and by the user's design, so that both look alike.
 */
import * as THREE from 'three/webgpu'
import { abs, clamp, color, float, floor, fract, fwidth, hash, max, min, mix, positionWorld, smoothstep, uv, vec2, vertexColor } from 'three/tsl'
import { centroid } from '../../geometry/measure'
import type { Poly, Pt, Ring } from '../../rules/types'

export const BAY = 3.2 // width of one window bay, m
export const STOREY = 3 // m

/** The same place always gets the same value from 0 to 1. */
export const noise = (x: number, y: number) => {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
  return s - Math.floor(s)
}

export const signedArea = (r: Ring) => r.reduce((s, p, i) => s + p.x * r[(i + 1) % r.length].y - r[(i + 1) % r.length].x * p.y, 0) / 2

/**
 * Windows drawn by the shader, not by a picture (the method of the vgpu modular-city example).
 * The wall uv counts bays across and storeys up, so one cell is one window bay of one storey.
 * Each shape has smooth edges a pixel wide. When a cell gets smaller than a few pixels, the
 * pattern fades to its average colour, so far walls do not shimmer.
 */
export type FacadeKind = 'surroundings' | 'office' | 'condo' | 'parking'

type V2 = THREE.Node<"vec2">
type Rect = { centre: [number, number]; half: [number, number] }

/** Cover of one smooth-edged rectangle in each cell, 0 to 1. */
function cover(cell: V2, size: V2, { centre, half }: Rect) {
  const d = abs(cell.sub(vec2(...centre)))
  const edge = max(size, vec2(1e-4))
  const h = vec2(...half)
  const inside = float(1).sub(smoothstep(h.sub(edge), h.add(edge), d))
  const detail = inside.x.mul(inside.y)
  const average = float(half[0] * 2 * half[1] * 2)
  return mix(detail, average, clamp(max(size.x, size.y).mul(3).sub(0.6), 0, 1))
}

/** Thin dark line at each floor, where there is no window. */
const floorLine = (cell: V2, size: V2) => float(1).sub(smoothstep(0.015, size.y.add(0.03), min(cell.y, float(1).sub(cell.y))))

/** Walls are darker near the ground, as in a model under a lamp. */
const contact = () => mix(float(0.62), float(1), smoothstep(0, 2.5, positionWorld.y))

function facadeColour(kind: FacadeKind) {
  const st = uv()
  const cell = fract(st)
  const size = fwidth(st)
  // The same cell always gets the same small change of shade.
  const pick = hash(floor(st.x).add(floor(st.y).mul(97)).add(positionWorld.x.add(positionWorld.z).mul(0.013).floor().mul(31)))

  if (kind === 'office') {
    // Blue glass curtain wall: two panes per bay, thin light frames.
    const frame = color(0xdbe4ee)
    const glass = mix(color(0x6f9fd8), color(0x3a6aa8), cell.y.oneMinus().mul(0.7).add(pick.mul(0.3)))
    const panes = max(cover(cell, size, { centre: [0.255, 0.5], half: [0.22, 0.44] }), cover(cell, size, { centre: [0.745, 0.5], half: [0.22, 0.44] }))
    return mix(frame, glass, panes)
  }
  if (kind === 'condo') {
    const wall = color(0xeef3fa)
    const glass = mix(color(0x4f86d1), color(0x3f6fb5), pick)
    const window = cover(cell, size, { centre: [0.5, 0.59], half: [0.31, 0.28] })
    const rail = cover(cell, size, { centre: [0.5, 0.21], half: [0.375, 0.04] })
    return mix(mix(wall, glass, window), color(0x7f97b3), rail).mul(float(1).sub(floorLine(cell, size).mul(0.1).mul(window.oneMinus())))
  }
  if (kind === 'parking') {
    // Open sides between columns.
    const opening = cover(cell, size, { centre: [0.555, 0.53], half: [0.445, 0.25] })
    return mix(color(0xc3c8cf), color(0x5f6772), opening)
  }
  // Surroundings: the wall colour of each building comes from its vertex colour.
  const wall = vertexColor()
  const glass = mix(color(0x55636e), color(0x7a8995), pick)
  const window = cover(cell, size, { centre: [0.5, 0.5], half: [0.21, 0.25] })
  const shade = float(1).sub(floorLine(cell, size).mul(0.12).mul(window.oneMinus()))
  return mix(wall, glass, window.mul(0.85)).mul(shade).mul(contact())
}

export function facadeMaterial(kind: FacadeKind): THREE.MeshLambertNodeMaterial {
  const material = new THREE.MeshLambertNodeMaterial()
  material.colorNode = facadeColour(kind)
  return material
}

export function geometryOf(position: ArrayLike<number>, colour: THREE.Color, uv?: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from(position), 3))
  const colours = new Float32Array(position.length)
  for (let i = 0; i < colours.length; i += 3) colour.toArray(colours, i)
  g.setAttribute('color', new THREE.BufferAttribute(colours, 3))
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return g
}

/** Outside walls of a shape from bottom to top. The texture repeats per bay and per storey. */
export function walls(poly: Poly, bottom: number, top: number, colour: THREE.Color, storeys = Math.max(1, Math.round((top - bottom) / STOREY))): THREE.BufferGeometry {
  const position: number[] = []
  const uv: number[] = []
  ;[poly.outer, ...poly.holes].forEach((ring, index) => {
    // Faces look out of the building: outer ring counter-clockwise, holes clockwise.
    const r = signedArea(ring) > 0 === (index === 0) ? ring : [...ring].reverse()
    r.forEach((a, i) => {
      const b = r[(i + 1) % r.length]
      const bays = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / BAY))
      position.push(a.x, bottom, -a.y, b.x, bottom, -b.y, b.x, top, -b.y, a.x, bottom, -a.y, b.x, top, -b.y, a.x, top, -a.y)
      uv.push(0, 0, bays, 0, bays, storeys, 0, 0, bays, storeys, 0, storeys)
    })
  })
  return geometryOf(position, colour, uv)
}

/** Copy the points of a three.js shape and give them one colour. */
export function painted(source: THREE.BufferGeometry, colour: THREE.Color): THREE.BufferGeometry {
  const flat = source.index ? source.toNonIndexed() : source
  const g = geometryOf(flat.getAttribute('position').array, colour)
  if (flat !== source) flat.dispose()
  source.dispose()
  return g
}

export function flatRoof(poly: Poly, height: number, colour: THREE.Color): THREE.BufferGeometry {
  const vec = (r: Ring) => r.map((p) => new THREE.Vector2(p.x, p.y))
  const shape = new THREE.Shape(vec(poly.outer))
  shape.holes = poly.holes.map((h) => new THREE.Path(vec(h)))
  return painted(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, height, 0), colour)
}

/** Pointed roof for a small house with four corners. */
export function pitchedRoof(ring: Ring, height: number, colour: THREE.Color): THREE.BufferGeometry {
  const r = signedArea(ring) > 0 ? ring : [...ring].reverse()
  const top = centroid(r)
  const position = r.flatMap((a, i) => {
    const b = r[(i + 1) % r.length]
    return [a.x, height, -a.y, b.x, height, -b.y, top.x, height + 1.8, -top.y]
  })
  return geometryOf(position, colour)
}

/** Equipment box on a flat roof. */
export const roofBox = (at: Pt, height: number, colour: THREE.Color, size = 2.4, tall = 1.2) =>
  painted(new THREE.BoxGeometry(size, tall, size).translate(at.x, height + tall / 2, -at.y), colour)
