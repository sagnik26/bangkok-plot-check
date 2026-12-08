/**
 * Shared look of the 3D city: walls with windows, flat roofs and roof boxes.
 * Used by the surroundings and by the user's design, so that both look alike.
 */
import * as THREE from 'three/webgpu'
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

/** A 64 × 64 px facade tile that repeats once per bay and once per storey. */
export function facadeTexture(draw: (c: CanvasRenderingContext2D) => void): THREE.Texture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  draw(canvas.getContext('2d')!)
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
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
