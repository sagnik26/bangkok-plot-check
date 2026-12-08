/** Ground plane is x (east) and -z (north). y is up. */
import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Floor, Poly, Pt, RoadEdge, Ring } from '../../rules/types'

export type ContextData = {
  buildings: { height: number; poly: Poly }[]
  roads: { width: number; line: Pt[] }[]
}

const lambert = (color: number, extra: THREE.MeshLambertMaterialParameters = {}) =>
  new THREE.MeshLambertMaterial({ color, ...extra })

const materials = {
  context: lambert(0xd6d9de),
  contextRoad: lambert(0xc3c7ce),
  plot: lambert(0x9fdcae),
  road: lambert(0xd9a05b),
  floor: lambert(0x60a5fa),
  parking: lambert(0x9ca3af),
  envelope: new THREE.MeshBasicMaterial({ color: 0x1d4ed8, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide }),
}
const lines = {
  plot: new THREE.LineBasicMaterial({ color: 0x1d4ed8 }),
  road: new THREE.LineBasicMaterial({ color: 0x92400e }),
  design: new THREE.LineBasicMaterial({ color: 0x1e3a5f }),
  envelope: new THREE.LineBasicMaterial({ color: 0x1d4ed8, transparent: true, opacity: 0.55 }),
}

const vec = (r: Ring) => r.map((p) => new THREE.Vector2(p.x, p.y))

function shapeOf(poly: Poly): THREE.Shape {
  const shape = new THREE.Shape(vec(poly.outer))
  shape.holes = poly.holes.map((h) => new THREE.Path(vec(h)))
  return shape
}

function prism(poly: Poly, bottom: number, top: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shapeOf(poly), { depth: top - bottom, bevelEnabled: false })
  g.rotateX(-Math.PI / 2)
  g.translate(0, bottom, 0)
  g.deleteAttribute('uv')
  return g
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
function strip(a: Pt, b: Pt, width: number, offset: number, y: number): THREE.BufferGeometry {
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

export function buildContext(data: ContextData): THREE.Object3D[] {
  const blocks = data.buildings.map((b) => prism(b.poly, 0, b.height))
  const roads = data.roads.flatMap((r) => r.line.slice(1).map((b, i) => strip(r.line[i], b, r.width, 0, -0.15)))
  const ground = tip(new THREE.Mesh(new THREE.CircleGeometry(320, 64).rotateX(-Math.PI / 2), lambert(0xe6e8ec)), 'Ground around the plot')
  ground.position.y = -0.4
  return [
    ground,
    ...merged(blocks, materials.context, { tip: 'Existing building (OpenStreetMap; height is often an estimate)' }),
    ...merged(roads, materials.contextRoad, { tip: 'Existing road (OpenStreetMap; width is an estimate)' }),
  ]
}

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
  return [
    tip(new THREE.Mesh(ground, materials.plot), 'Your plot: the green part outside the building is open space'),
    ...merged(roadStrips, materials.road, { tip: 'Road that you marked, drawn at the width that you entered' }),
    ...segments(border, lines.plot),
    ...segments(roadLines, lines.road),
  ]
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

export function buildDesign(floors: Floor[], use = 'Usable floor'): THREE.Object3D[] {
  const uses: THREE.BufferGeometry[] = []
  const parking: THREE.BufferGeometry[] = []
  const edges: number[] = []
  for (const f of floors)
    for (const poly of f.polys) {
      // A small gap lets the user count the floors.
      ;(f.parking ? parking : uses).push(prism(poly, f.bottom + 0.05, f.top - 0.3))
      for (const ring of [poly.outer, ...poly.holes]) outline(edges, ring, f.top - 0.29)
    }
  return [
    ...merged(uses, materials.floor, { floors: floors.filter((f) => !f.parking), use }),
    ...merged(parking, materials.parking, { floors: floors.filter((f) => f.parking), use: 'Parking floor (counts in floor area and height)' }),
    ...segments(edges, lines.design),
  ]
}
