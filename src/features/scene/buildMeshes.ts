/** Ground plane is x (east) and -z (north). y is up. */
import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { centroid, pointInRing } from '../../geometry/measure'
import type { Floor, Poly, Pt, RoadEdge, Ring } from '../../rules/types'
import { facadeTexture, flatRoof, roofBox, signedArea, walls } from './cityStyle'

const lambert = (color: number, extra: THREE.MeshLambertMaterialParameters = {}) =>
  new THREE.MeshLambertMaterial({ color, ...extra })

const materials = {
  plot: lambert(0x9fdcae),
  road: lambert(0xd9a05b),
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
  return [
    ...shaded([tip(new THREE.Mesh(ground, materials.plot), 'Your plot: the green part outside the building is open space')], false),
    ...shaded(merged(roadStrips, materials.road, { tip: 'Road that you marked, drawn at the width that you entered' }), false),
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

const SLAB = 0.45 // m, the light band at each floor line

let designLook: ReturnType<typeof makeDesignLook> | null = null
function makeDesignLook() {
  const textured = (draw: Parameters<typeof facadeTexture>[0]) => new THREE.MeshLambertMaterial({ map: facadeTexture(draw) })
  return {
    // Office: a blue glass curtain wall with thin light frames.
    office: textured((c) => {
      c.fillStyle = '#dbe4ee'
      c.fillRect(0, 0, 64, 64)
      const glass = c.createLinearGradient(0, 0, 64, 64)
      glass.addColorStop(0, '#6f9fd8')
      glass.addColorStop(1, '#3a6aa8')
      c.fillStyle = glass
      c.fillRect(3, 4, 58, 56)
    }),
    // Condo: light walls, blue windows and a balcony rail under each window.
    condo: textured((c) => {
      c.fillStyle = '#eef3fa'
      c.fillRect(0, 0, 64, 64)
      c.fillStyle = '#4f86d1'
      c.fillRect(12, 8, 40, 36)
      c.fillStyle = '#7f97b3'
      c.fillRect(8, 48, 48, 5)
    }),
    // Parking: open sides between columns.
    parking: textured((c) => {
      c.fillStyle = '#c3c8cf'
      c.fillRect(0, 0, 64, 64)
      c.fillStyle = '#5f6772'
      c.fillRect(7, 14, 57, 32)
    }),
    slab: lambert(0xf3f5f8),
    roof: lambert(0xa9c4e8), // light blue, so the design stands out from the beige roofs around it
    equipment: lambert(0x9aa6b3),
  }
}

function designMesh(parts: THREE.BufferGeometry[], material: THREE.Material, userData: Record<string, unknown>): THREE.Mesh[] {
  return shaded(merged(parts, material, userData), true)
}

/** The selected design, in the same style as the surroundings but in its own colours. */
export function buildDesign(floors: Floor[], use = 'Usable floor'): THREE.Object3D[] {
  const look = (designLook ??= makeDesignLook())
  const white = new THREE.Color(0xffffff)
  const uses: THREE.BufferGeometry[] = []
  const parking: THREE.BufferGeometry[] = []
  const slabs: THREE.BufferGeometry[] = []
  const roofs: THREE.BufferGeometry[] = []
  const equipment: THREE.BufferGeometry[] = []
  floors.forEach((f, index) => {
    for (const poly of f.polys) {
      ;(f.parking ? parking : uses).push(walls(poly, f.bottom, f.top - SLAB, white, 1))
      slabs.push(walls(poly, f.top - SLAB, f.top, white, 1))
      // A roof on every floor covers the terraces where the floor above steps back.
      roofs.push(flatRoof(poly, f.top, white))
      if (index !== floors.length - 1) continue
      const at = centroid(poly.outer)
      if (Math.abs(signedArea(poly.outer)) > 150 && pointInRing(at, poly.outer)) {
        equipment.push(roofBox(at, f.top, white, 4, 1.8), roofBox({ x: at.x + 4.5, y: at.y + 1 }, f.top, white, 2.2, 1.2))
      }
    }
  })
  const office = use.startsWith('Office')
  return [
    ...designMesh(uses, office ? look.office : look.condo, { floors: floors.filter((f) => !f.parking), use }),
    ...designMesh(parking, look.parking, { floors: floors.filter((f) => f.parking), use: 'Parking floor (counts in floor area and height)' }),
    ...designMesh(slabs, look.slab, { tip: 'Floor slab of the design' }),
    ...designMesh(roofs, look.roof, { tip: 'Roof or terrace of the design' }),
    ...designMesh(equipment, look.equipment, { tip: 'Roof equipment (illustrative)' }),
  ]
}
