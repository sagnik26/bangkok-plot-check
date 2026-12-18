/** Ground plane is x (east) and -z (north). y is up. */
import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Floor, Poly, Pt, RoadEdge, Ring } from '../../rules/types'
import { flatRoof, walls } from './cityStyle'

const lambert = (color: number, extra: THREE.MeshLambertMaterialParameters = {}) =>
  new THREE.MeshLambertMaterial({ color, ...extra })

const materials = {
  plot: lambert(0x9fdcae),
  road: lambert(0xd9a05b),
  planted: lambert(0x4fa866),
  halo: new THREE.MeshBasicMaterial({ color: 0xc7dafc, transparent: true, opacity: 0.9, depthWrite: false }),
  envelope: new THREE.MeshBasicMaterial({ color: 0x1d4ed8, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide }),
}
const lines = {
  plot: new THREE.LineBasicMaterial({ color: 0x1d4ed8 }),
  road: new THREE.LineBasicMaterial({ color: 0x92400e }),
  envelope: new THREE.LineBasicMaterial({ color: 0x1d4ed8, transparent: true, opacity: 0.55 }),
}

const vec = (r: Ring) => r.map((p) => new THREE.Vector2(p.x, p.y))

function shapeOf(poly: Poly): THREE.Shape {
  const shape = new THREE.Shape(vec(poly.outer))
  shape.holes = poly.holes.map((h) => new THREE.Path(vec(h)))
  return shape
}

function merged(parts: THREE.BufferGeometry[], material: THREE.Material, userData: Record<string, unknown> = {}): THREE.Mesh[] {
  if (!parts.length) return []
  const geometry = mergeGeometries(parts)
  parts.forEach((p) => p.dispose())
  const mesh = new THREE.Mesh(geometry, material)
  mesh.userData = userData
  return [mesh]
}

const tip = <T extends THREE.Object3D>(object: T, text: string): T => {
  object.userData = { tip: text }
  return object
}

function segments(points: number[], material: THREE.LineBasicMaterial): THREE.LineSegments[] {
  if (!points.length) return []
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  return [new THREE.LineSegments(g, material)]
}

function outline(out: number[], ring: Ring, y: number) {
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]
    out.push(a.x, y, -a.y, b.x, y, -b.y)
  })
}

/** Flat strip between two ground points. */
export function strip(a: Pt, b: Pt, width: number, offset: number, y: number): THREE.BufferGeometry {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const nx = -(b.y - a.y) / length, ny = (b.x - a.x) / length
  const inner = offset - width / 2, outer = offset + width / 2
  const corner = (p: Pt, d: number) => [p.x + nx * d, y, -(p.y + ny * d)]
  const g = new THREE.BufferGeometry()
  const v = [corner(a, inner), corner(b, inner), corner(b, outer), corner(a, inner), corner(b, outer), corner(a, outer)].flat()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  g.computeVertexNormals()
  return g
}

const shaded = <T extends THREE.Object3D>(objects: T[], cast: boolean): T[] =>
  objects.map((o) => Object.assign(o, { castShadow: cast, receiveShadow: true }))

export function buildSite(ring: Ring, roads: RoadEdge[]): THREE.Object3D[] {
  const ground = new THREE.ShapeGeometry(shapeOf({ outer: ring, holes: [] }))
  ground.rotateX(-Math.PI / 2)
  ground.translate(0, 0.02, 0)
  let turn = 0
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]
    turn += p.x * q.y - q.x * p.y
  })
  const roadStrips: THREE.BufferGeometry[] = []
  const roadLines: number[] = []
  for (const r of roads) {
    const a = ring[r.edge], b = ring[(r.edge + 1) % ring.length]
    if (!a || !b) continue
    // The strip shows the entered road width, outside the plot.
    roadStrips.push(strip(a, b, r.width, (turn > 0 ? -1 : 1) * (r.width / 2), 0.05))
    roadLines.push(a.x, 0.4, -a.y, b.x, 0.4, -b.y)
  }
  const border: number[] = []
  outline(border, ring, 0.3)
  // A light band around the plot, so the eye finds it among the warm surroundings.
  const halo = ring.map((a, i) => strip(a, ring[(i + 1) % ring.length], 4, (turn > 0 ? -1 : 1) * 2, 0.03))
  return [
    ...merged(halo, materials.halo, { tip: 'Edge of your plot' }),
    ...shaded([tip(new THREE.Mesh(ground, materials.plot), 'Your plot: the green part outside the building is open space')], false),
    ...shaded(merged(roadStrips, materials.road, { tip: 'Road that you marked, drawn at the width that you entered' }), false),
    ...segments(border, lines.plot),
    ...segments(roadLines, lines.road),
  ]
}

/** The ground that can be planted: an estimate. */
export function buildPlanted(polys: Poly[]): THREE.Object3D[] {
  const parts = polys.map((p) => {
    const g = new THREE.ShapeGeometry(shapeOf(p))
    g.rotateX(-Math.PI / 2)
    g.translate(0, 0.06, 0)
    return g
  })
  return shaded(merged(parts, materials.planted, { tip: 'Ground for planting (estimate): the open space without the car way and the fire road' }), false)
}

export function buildEnvelope(floors: Floor[]): THREE.Object3D[] {
  const walls: number[] = []
  const edges: number[] = []
  floors.forEach((f, index) => {
    const above = floors[index + 1]
    for (const poly of f.polys)
      for (const ring of [poly.outer, ...poly.holes]) {
        ring.forEach((a, i) => {
          const b = ring[(i + 1) % ring.length]
          walls.push(a.x, f.bottom, -a.y, b.x, f.bottom, -b.y, b.x, f.top, -b.y, a.x, f.bottom, -a.y, b.x, f.top, -b.y, a.x, f.top, -a.y)
        })
        // Outline only where the shape changes, and at the top.
        if (!above || Math.abs(above.area - f.area) > 0.5) outline(edges, ring, f.top)
        if (index === 0) outline(edges, ring, 0.35)
      }
  })
  if (!walls.length) return []
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(walls, 3))
  const space = tip(new THREE.Mesh(g, materials.envelope), 'Allowed space: the building must stay inside this blue shape (setbacks and height rules)')
  return [space, ...segments(edges, lines.envelope)]
}

const SLAB = 0.3 // m, the white line at each floor

/**
 * The design is a study model, not a real building: smooth walls in the colour of the use,
 * a white line at each floor and dark edges. The surroundings have windows, so the design
 * is the only smooth object in the view.
 */
export const USE_COLOURS = {
  condo: { wall: 0x2f8cff, roof: 0x3d97ff, edge: 0x1e3a8a },
  office: { wall: 0x6b6bff, roof: 0x7a7aff, edge: 0x312e81 },
  parking: { wall: 0x9ca3af, roof: 0xd1d5db, edge: 0x374151 },
}

let designLook: ReturnType<typeof makeDesignLook> | null = null
function makeDesignLook() {
  // A little light of its own, so the design stays bright in shadow and after tone mapping.
  const glow = (colour: number, amount: number) => lambert(colour, { emissive: new THREE.Color(colour).multiplyScalar(amount) })
  const look = (c: { wall: number; roof: number; edge: number }, amount = 0.35) => ({
    wall: glow(c.wall, amount),
    roof: glow(c.roof, amount),
    edge: new THREE.LineBasicMaterial({ color: c.edge }),
    // Parts behind other buildings show through as a faint ghost.
    ghost: new THREE.MeshBasicMaterial({ color: c.wall, transparent: true, opacity: 0.4, depthWrite: false, depthFunc: THREE.GreaterDepth }),
  })
  return {
    condo: look(USE_COLOURS.condo),
    office: look(USE_COLOURS.office),
    parking: look(USE_COLOURS.parking, 0.15),
    slab: lambert(0xffffff),
  }
}

function designMesh(parts: THREE.BufferGeometry[], material: THREE.Material, userData: Record<string, unknown>): THREE.Mesh[] {
  return shaded(merged(parts, material, userData), true)
}

/** A copy of the walls that draws only where something hides them. It does not take the pointer. */
function ghostOf(meshes: THREE.Mesh[], material: THREE.Material): THREE.Mesh[] {
  return meshes.map((m) => {
    const ghost = new THREE.Mesh(m.geometry.clone(), material)
    ghost.renderOrder = 10
    ghost.raycast = () => {}
    return ghost
  })
}

/** The selected design as a study model: one colour for each use, a white line at each floor, dark edges. */
export function buildDesign(floors: Floor[], use = 'Usable floor'): THREE.Object3D[] {
  const look = (designLook ??= makeDesignLook())
  const office = use.startsWith('Office')
  const main = office ? look.office : look.condo
  const white = new THREE.Color(0xffffff)
  const parts = { uses: [] as THREE.BufferGeometry[], parking: [] as THREE.BufferGeometry[], slabs: [] as THREE.BufferGeometry[], useRoofs: [] as THREE.BufferGeometry[], parkingRoofs: [] as THREE.BufferGeometry[] }
  const edges = { use: [] as number[], parking: [] as number[] }
  floors.forEach((f, index) => {
    const above = floors[index + 1]
    const edge = f.parking ? edges.parking : edges.use
    for (const poly of f.polys) {
      ;(f.parking ? parts.parking : parts.uses).push(walls(poly, f.bottom, f.top - SLAB, white, 1))
      parts.slabs.push(walls(poly, f.top - SLAB, f.top, white, 1))
      // A roof on every floor covers the terraces where the floor above steps back.
      ;(f.parking ? parts.parkingRoofs : parts.useRoofs).push(flatRoof(poly, f.top, white))
      for (const ring of [poly.outer, ...poly.holes]) {
        // Edges: the outline where the shape changes, the base, and each corner.
        if (!above || Math.abs(above.area - f.area) > 0.5 || above.parking !== f.parking) outline(edge, ring, f.top + 0.02)
        if (index === 0) outline(edge, ring, 0.05)
        for (const c of ring) edge.push(c.x, f.bottom, -c.y, c.x, f.top, -c.y)
      }
    }
  })
  const useWalls = designMesh(parts.uses, main.wall, { floors: floors.filter((f) => !f.parking), use })
  const parkingWalls = designMesh(parts.parking, look.parking.wall, { floors: floors.filter((f) => f.parking), use: 'Parking floor (counts in floor area and height)' })
  return [
    ...useWalls,
    ...parkingWalls,
    ...designMesh(parts.slabs, look.slab, { tip: 'Floor line of the design' }),
    ...designMesh(parts.useRoofs, main.roof, { tip: 'Roof or terrace of the design' }),
    ...designMesh(parts.parkingRoofs, look.parking.roof, { tip: 'Roof of the parking floors' }),
    ...segments(edges.use, main.edge),
    ...segments(edges.parking, look.parking.edge),
    ...ghostOf(useWalls, main.ghost),
    ...ghostOf(parkingWalls, look.parking.ghost),
  ]
}
