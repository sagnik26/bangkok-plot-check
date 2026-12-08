import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { solve } from '../src/designs/solve'
import { makeFrame, toLocal } from '../src/geometry/project'
import { pointInRing, polysArea, ringArea } from '../src/geometry/measure'
import { DEFAULT_ASSUMPTIONS } from '../src/rules/yor9'
import type { LngLat, RoadEdge, SolveInput } from '../src/rules/types'

const rect = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 50 }, { x: 0, y: 50 }]
const input = (over: Partial<SolveInput> = {}): SolveInput => ({
  plot: rect,
  roads: [{ edge: 0, width: 8 }],
  type: 'condo',
  bigUnits: false,
  station: false,
  assumptions: DEFAULT_ASSUMPTIONS,
  ...over,
})

const demo = JSON.parse(readFileSync(new URL('../constants/data/demo-plots.geojson', import.meta.url), 'utf8'))
const demoPlot = (i: number) => {
  const ring: LngLat[] = demo.features[i].geometry.coordinates[0].slice(0, -1)
  const frame = makeFrame(ring)
  return { plot: ring.map((p) => toLocal(frame, p)), roads: demo.features[i].properties.roads as RoadEdge[] }
}

function expectSound(data: SolveInput) {
  const result = solve(data)
  if (!result.ok) throw new Error(result.reason)
  const plotArea = ringArea(data.plot)
  const [max, open] = result.designs
  for (const other of result.designs.slice(1))
    if (other.passes) expect(max.usable).toBeGreaterThanOrEqual(other.usable - 1)
  for (const d of result.designs.filter((x) => x.passes)) {
    expect(d.gfa).toBeLessThanOrEqual(7 * plotArea + 0.5)
    expect(d.floors.reduce((s, f) => s + polysArea(f.polys), 0)).toBeCloseTo(d.gfa, 3)
    expect(d.floors.every((f) => f.polys.every((p) => p.outer.every((q) => pointInRing(q, data.plot))))).toBe(true)
    if (!d.large) {
      expect(d.height).toBeLessThan(23)
      expect(d.gfa).toBeLessThan(10_000)
    }
  }
  return result
}

describe('rectangle 40 x 50 m on an 8 m road (manual check)', () => {
  it('stays below 23 m and 10,000 m², with two passing designs', () => {
    const r = expectSound(input())
    const [max, open, tower] = r.designs
    expect(max.passes).toBe(true)
    expect(open.passes).toBe(true)
    expect(tower.passes).toBe(false)
    expect(tower.reason).toMatch(/12 m of frontage/)
    expect(r.limit).toMatch(/below 23 m/)
    // 7 floors of 3 m fit below 23 m. Each plate is at most 70% of 2,000 m².
    expect(max.height).toBeLessThanOrEqual(21)
    expect(max.footprint).toBeLessThanOrEqual(1400)
    expect(max.gfa).toBeGreaterThan(8500)
    expect(open.footprint).toBeLessThanOrEqual(0.6 * max.footprint + 1)
  })
  it('allows a tall building on an 18 m road, up to FAR 7', () => {
    const r = expectSound(input({ roads: [{ edge: 0, width: 18 }] }))
    expect(r.designs[0].gfa).toBeGreaterThan(10_000)
    expect(r.designs[2].passes).toBe(true)
    expect(r.designs[2].height).toBeGreaterThanOrEqual(23)
  })
  it('keeps an office at 10,000 m² without a 16 m road or a station', () => {
    const base = input({ type: 'office', roads: [{ edge: 0, width: 12 }] })
    expect(expectSound(base).designs[0].gfa).toBeLessThanOrEqual(10_000)
    expect(expectSound({ ...base, station: true }).designs[0].gfa).toBeGreaterThan(10_000)
  })
  it('gives more parking floors when units are 60 m² or larger', () => {
    const small = expectSound(input()).designs[0]
    const big = expectSound(input({ bigUnits: true })).designs[0]
    expect(big.spaces).toBeGreaterThanOrEqual(Math.floor(big.usable / 60))
    expect(big.spaces / big.usable).toBeGreaterThan(small.spaces / small.usable)
  })
})

describe('demo plots', () => {
  for (const [i, name] of [[0, 'A'], [1, 'C']] as const) {
    for (const type of ['condo', 'office'] as const) {
      it(`plot ${name}, ${type}: two designs pass`, () => {
        const r = expectSound(input({ ...demoPlot(i), type }))
        const failed = r.designs.slice(0, 2).filter((d) => !d.passes).map((d) => `${d.name}: ${d.reason}`)
        expect(failed).toEqual([])
      })
    }
  }
})

describe('Maximum area is the largest design', () => {
  it('on demo plot A with 18 m roads, where the tower search finds more', () => {
    const base = demoPlot(0)
    expectSound(input({ plot: base.plot, roads: base.roads.map((r) => ({ ...r, width: 18 })) }))
  })
})

describe('plots that are hard', () => {
  it('names the problem for a plot that is too thin', () => {
    const r = solve(input({ plot: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 80 }, { x: 0, y: 80 }] }))
    expect(r.ok && r.designs[0].passes).toBe(false)
    expect(r.ok && r.designs[0].reason).toMatch(/8 m wide/)
  })
  it('gives designs on a very large plot, where upper floors step far back', () => {
    const plot = [{ x: 0, y: 0 }, { x: 440, y: 0 }, { x: 440, y: 440 }, { x: 0, y: 440 }]
    const r = expectSound(input({ plot, roads: [{ edge: 0, width: 30 }] }))
    expect(r.designs[0].passes).toBe(true)
    expect(r.designs[0].gfa).toBeGreaterThan(6.9 * 440 * 440)
  }, 30_000)
  it('asks for a road', () => {
    expect(solve(input({ roads: [] }))).toEqual({ ok: false, reason: 'Click each plot edge that faces a road.' })
  })
  it('survives random star shapes without breaking a limit', () => {
    let seed = 7
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let t = 0; t < 25; t++) {
      const n = 4 + Math.floor(random() * 9)
      const plot = Array.from({ length: n }, (_, i) => {
        const angle = (i / n) * Math.PI * 2
        const radius = 18 + random() * 45
        return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius }
      })
      const type = t % 2 ? 'office' : 'condo'
      expectSound(input({ plot, type, roads: [{ edge: 0, width: [6, 10, 16, 30][t % 4] }], bigUnits: t % 3 === 0 }))
    }
  }, 120_000)
})
