/** A click on a merged mesh of surroundings must find the right building. */
import { describe, expect, it } from 'vitest'
import type * as THREE from 'three/webgpu'
import { buildContext, ownerOf, type PartIndex } from '../src/features/scene/buildSurroundings'

const square = (x: number, size: number) => [
  { x, y: 0 },
  { x: x + size, y: 0 },
  { x: x + size, y: size },
  { x, y: size },
]

describe('ownerOf', () => {
  const a = { height: 9, guessed: false, area: 1, poly: { outer: [], holes: [] } }
  const b = { ...a, height: 30 }
  const c = { ...a, height: 12 }
  const index: PartIndex = { starts: [0, 24, 60], owners: [a, b, c] }

  it('finds the building of a vertex', () => {
    expect(ownerOf(index, 0)).toBe(a)
    expect(ownerOf(index, 23)).toBe(a)
    expect(ownerOf(index, 24)).toBe(b)
    expect(ownerOf(index, 59)).toBe(b)
    expect(ownerOf(index, 900)).toBe(c)
  })

  it('returns null with no parts or a negative vertex', () => {
    expect(ownerOf({ starts: [], owners: [] }, 0)).toBeNull()
    expect(ownerOf(index, -1)).toBeNull()
  })
})

describe('buildContext part index', () => {
  it('maps every wall vertex to its own building', () => {
    const buildings = [
      { height: 20, poly: { outer: square(0, 30), holes: [] } },
      { height: 40, poly: { outer: square(100, 30), holes: [] } },
    ]
    const meshes = buildContext({ buildings, removed: [], roads: [], plot: [] })
    const walls = (meshes as THREE.Mesh[]).find((m) => (m.userData.parts as PartIndex | undefined)?.owners.length === 2)
    expect(walls).toBeDefined()
    const parts = walls!.userData.parts as PartIndex
    const position = walls!.geometry.getAttribute('position')
    // The last vertex belongs to the second building, the first to the first.
    expect(ownerOf(parts, 0)!.height).toBe(20)
    expect(ownerOf(parts, position.count - 1)!.height).toBe(40)
    // Each building's walls stay inside its own outline.
    for (let i = 0; i < position.count; i++) {
      const owner = ownerOf(parts, i)!
      const x = position.getX(i)
      expect(owner.height === 20 ? x <= 30.01 : x >= 99.99).toBe(true)
    }
  })
})
