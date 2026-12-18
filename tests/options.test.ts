/** Own maximum of floors, ground for planting, unit mix, value, and what would let the user build more. */
import { describe, expect, it } from 'vitest'
import { mainRoad, whatMore } from '../src/designs/more'
import { checkDesign } from '../src/designs/check'
import { plantedGround } from '../src/designs/planted'
import { solve } from '../src/designs/solve'
import { valueOf } from '../src/designs/value'
import { DEFAULT_ASSUMPTIONS } from '../src/rules/yor9'
import type { Floor, Poly, Ring, SolveInput } from '../src/rules/types'

const box = (x: number, y: number, w: number, h: number): Ring => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }]
const input = (over: Partial<SolveInput> = {}): SolveInput => ({
  plot: box(0, 0, 40, 50), roads: [{ edge: 0, width: 8 }], type: 'condo', bigUnits: false, station: false,
  assumptions: DEFAULT_ASSUMPTIONS, maxFloors: null, mix: null, ...over,
})
const run = (over: Partial<SolveInput> = {}) => {
  const r = solve(input(over))
  if (!r.ok) throw new Error(r.reason)
  return r
}

describe('maximum floors', () => {
  it('keeps each design within the number, and names the limit of the user', () => {
    const r = run({ maxFloors: 4 })
    expect(r.designs.every((d) => d.floors.length <= 4)).toBe(true)
    expect(r.designs[0].passes).toBe(true)
    expect(r.limit).toMatch(/Your own maximum of 4 floors.*not a legal limit/)
  })
  it('changes nothing when it is above the legal limit or empty', () => {
    const shape = (r: ReturnType<typeof run>) => ({ limit: r.limit, designs: r.designs.map((d) => [d.gfa, d.floors.length, d.reason]) })
    expect(shape(run({ maxFloors: 90 }))).toEqual(shape(run()))
    expect(shape(run({ maxFloors: undefined }))).toEqual(shape(run()))
  })
  it('says that the number is too low for a tower', () => {
    const tower = run({ roads: [{ edge: 0, width: 18 }], maxFloors: 7 }).designs[2]
    expect(tower.passes).toBe(false)
    expect(tower.reason).toMatch(/at least 8 floors. Your maximum is 7 floors/)
    expect(run({ roads: [{ edge: 0, width: 18 }], maxFloors: 8 }).designs[2].passes).toBe(true)
  })
})

describe('ground for planting', () => {
  const floors = (footprint: Ring): Floor[] => [{ index: 1, bottom: 0, top: 3, parking: false, polys: [{ outer: footprint, holes: [] }], area: 0 }]
  const planted = (footprint: Ring) => checkDesign(input(), floors(footprint)).find((c) => c.id === 'planted')!
  it('passes with free ground and fails without it', () => {
    expect(planted(box(5, 5, 20, 20)).pass).toBe(true)
    expect(planted(box(1, 1, 38, 46)).pass).toBe(false)
  })
  it('leaves out the building, the car way and the fire road', () => {
    const footprint: Poly[] = [{ outer: box(10, 10, 20, 20), holes: [] }]
    // 2,000 - 400 - a 6 m way over the 10 m in front of the building.
    expect(plantedGround(input(), footprint, false).area).toBeCloseTo(1540, 0)
    // Large: 32 x 32 m with the fire road, and a 12 m way over 4 m.
    expect(plantedGround(input(), footprint, true).area).toBeCloseTo(2000 - 1024 - 48, 0)
  })
  it('gives ground to each passing design', () => {
    for (const d of run({ roads: [{ edge: 0, width: 18 }] }).designs) if (d.passes) expect(d.plantedArea).toBeGreaterThan(0)
  })
})

describe('unit mix in a design', () => {
  it('counts homes, and large homes need parking', () => {
    const small = run({ mix: [{ size: 30, share: 100 }] }).designs[0]
    const large = run({ mix: [{ size: 60, share: 100 }] }).designs[0]
    expect(small.units![0].count).toBe(Math.floor((small.usable * 0.75) / 30 + 1e-9))
    expect(large.spaces).toBeGreaterThanOrEqual(large.units![0].count)
    expect(run().designs[0].units).toBeNull()
  })
})

describe('value', () => {
  const design = run().designs[0]
  it('gives the saleable area and a cost range', () => {
    const v = valueOf(input(), design, null)!
    expect(v.net).toBeCloseTo(design.usable * 0.75)
    expect(v.cost!.high).toBeGreaterThan(v.cost!.low)
    expect(v.perNet!.low).toBeCloseTo(v.cost!.low / v.net)
  })
  it('uses separate rates of the user for use floors and parking floors', () => {
    const v = valueOf(input(), design, { useLow: 10, useHigh: 20, parkingLow: 1, parkingHigh: 2 })!
    expect(v.cost!.low).toBeCloseTo(design.usable * 10 + (design.gfa - design.usable))
    expect(v.cost!.high).toBeCloseTo(v.cost!.low * 2)
  })
  it('shows no cost with an empty rate, and nothing for a design that does not fit', () => {
    const v = valueOf(input(), design, { useLow: null, useHigh: 20, parkingLow: 1, parkingHigh: 2 })!
    expect(v.cost).toBeNull()
    expect(v.net).toBeGreaterThan(0)
    expect(valueOf(input(), run().designs[2], null)).toBeNull()
  })
})

describe('what would let the user build more', () => {
  const more = (over: Partial<SolveInput>) => whatMore(input(over), solve(input(over)))
  it('shows the 10 m road below the limit, with the numbers of the solver', () => {
    const [first] = more({ roads: [{ edge: 0, width: 9.5 }] })
    const real = run({ roads: [{ edge: 0, width: 10 }] }).designs[0]
    expect(first).toMatchObject({ id: 'road10', gfa: real.gfa, floors: real.floors.length, tower: true })
    expect(more({ roads: [{ edge: 0, width: 10 }] }).map((m) => m.id)).not.toContain('road10')
  })
  it('shows the 16 m road and the station for an office only', () => {
    const office = { type: 'office' as const, roads: [{ edge: 0, width: 15.5 }] }
    expect(more(office).map((m) => m.id)).toEqual(expect.arrayContaining(['road16', 'station']))
    // At 16 m, only a wider road can still add area (the height rule).
    expect(more({ ...office, roads: [{ edge: 0, width: 16 }] }).map((m) => m.id).filter((id) => id !== 'road18')).toEqual([])
    expect(more({ ...office, station: true }).map((m) => m.id)).not.toContain('station')
  })
  it('shows the 18 m road only where it gives more area', () => {
    const big = box(0, 0, 90, 90)
    expect(more({ plot: big, roads: [{ edge: 0, width: 17.5 }] }).map((m) => m.id)).toEqual(['road18'])
    expect(more({ plot: big, roads: [{ edge: 0, width: 18 }] })).toEqual([])
    // On the small plot, FAR 7 gives less than 30,000 m²: no line.
    expect(more({ roads: [{ edge: 0, width: 17.5 }] })).toEqual([])
  })
  it('leaves out a road with less than 12 m of frontage', () => {
    const plot = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 40, y: 10 }, { x: 40, y: 50 }, { x: 0, y: 50 }]
    expect(more({ plot, roads: [{ edge: 0, width: 8 }] })).toEqual([])
  })
  it('widens the whole road when a corner splits its edge, but not a second road', () => {
    const plot = [{ x: 0, y: 0 }, { x: 8, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 50 }, { x: 0, y: 50 }]
    const roads = [0, 1, 2].map((edge) => ({ edge, width: 8 }))
    expect(mainRoad(input({ plot, roads: roads.slice(0, 2) })).sort()).toEqual([0, 1])
    expect(mainRoad(input({ plot, roads }))).toEqual([2])
  })
})
