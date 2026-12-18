/** Existing buildings and roads on the plot. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { findConflicts } from '../src/site/conflicts'
import type { Surroundings } from '../src/site/surroundings'
import type { LngLat } from '../src/rules/types'

const KX = 111320 * Math.cos((13.7 * Math.PI) / 180), KY = 110574
const at = (x: number, y: number): LngLat => [100.5 + x / KX, 13.7 + y / KY]
const box = (x: number, y: number, w: number, h: number): LngLat[] => [at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h)]
const building = (x: number, y: number, w: number, h: number) => ({ height: 10, rings: [[...box(x, y, w, h), at(x, y)]] })
const road = (kind: string, ...line: [number, number][]) => ({ kind, line: line.map(([x, y]) => at(x, y)) })
const data = (over: Partial<Surroundings>): Surroundings => ({ buildings: [], roads: [], ...over })
// 40 x 50 m. Edge 0 is the south edge and faces a road.
const plot = box(0, 0, 40, 50)
const front = [{ edge: 0, width: 8 }]

describe('road length', () => {
  it('counts a road once when two map tiles both hold it', () => {
    const lane = road('service', [20, -10], [20, 60])
    const part = road('service', [20, 10], [20, 60])
    const one = findConflicts(plot, front, data({ roads: [lane] })).roads[0].length
    expect(findConflicts(plot, front, data({ roads: [lane, part] })).roads[0].length).toBeCloseTo(one, 0)
  })
})

describe('existing buildings', () => {
  it('finds nothing on an empty plot', () => {
    const c = findConflicts(plot, front, data({ buildings: [building(60, 0, 10, 10)] }))
    expect(c).toMatchObject({ count: 0, crossing: 0, roads: [], publicRoad: null })
  })
  it('counts a building inside the plot', () => {
    expect(findConflicts(plot, front, data({ buildings: [building(10, 10, 10, 10)] }))).toMatchObject({ count: 1, crossing: 0 })
  })
  it('finds a building across the plot line with its centre outside', () => {
    // 4 m of 20 m is on the plot.
    const c = findConflicts(plot, front, data({ buildings: [building(36, 10, 20, 10)] }))
    expect(c).toMatchObject({ count: 1, crossing: 1 })
    expect(c.buildings).toEqual([{ index: 0, kind: 'crossing', duplicate: false }])
  })
  it('leaves a neighbour that only touches the plot line', () => {
    expect(findConflicts(plot, front, data({ buildings: [building(40, 10, 20, 10), building(39.4, 30, 20, 10)] })).count).toBe(0)
  })
  it('counts a building once when the map data has it twice, and still removes both outlines', () => {
    const c = findConflicts(plot, front, data({ buildings: [building(12, 12, 5, 5), building(10, 10, 10, 10)] }))
    expect(c.count).toBe(1)
    expect(c.buildings.map((b) => b.index).sort()).toEqual([0, 1])
  })
  it('finds the buildings under Example A: 6 outlines, of 5 buildings', () => {
    const json = (f: string) => JSON.parse(readFileSync(new URL(`../constants/data/${f}`, import.meta.url), 'utf8'))
    const demo = json('demo-plots.geojson').features[0]
    const c = findConflicts(demo.geometry.coordinates[0].slice(0, -1), demo.properties.roads, json('surroundings/a.json'))
    expect(c.buildings).toHaveLength(6)
    expect(c.count).toBe(5)
    expect(c.publicRoad).toBeNull()
  })
})

describe('roads on the plot', () => {
  it('warns about a public road across the plot, and names the most important one', () => {
    const c = findConflicts(plot, front, data({ roads: [road('minor', [-20, 30], [60, 30]), road('motorway', [20, -50], [20, 90])] }))
    expect(c.publicRoad).toMatchObject({ kind: 'motorway', name: 'motorway' })
    expect(c.roads).toHaveLength(2)
  })
  it('reports a lane, but not as a public road', () => {
    const c = findConflicts(plot, front, data({ roads: [road('service', [-20, 30], [60, 30])] }))
    expect(c.publicRoad).toBeNull()
    expect(c.roads[0]).toMatchObject({ kind: 'service', isPublic: false })
    expect(c.roads[0].length).toBeCloseTo(36, 0)
  })
  it('does not warn about the road that the plot faces', () => {
    const roads = [road('minor', [-50, -4], [90, -4]), road('minor', [-50, 4], [90, 4])]
    expect(findConflicts(plot, front, data({ roads })).roads).toEqual([])
    // Without the mark, the line inside the plot is a road across it.
    expect(findConflicts(plot, [], data({ roads })).publicRoad).not.toBeNull()
  })
  it('ignores a road that only clips a corner or runs on the plot line', () => {
    const roads = [road('minor', [-5, 5], [5, -5]), road('minor', [39, -20], [39, 80])]
    expect(findConflicts(plot, front, data({ roads })).roads).toEqual([])
  })
})
