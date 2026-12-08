import { describe, expect, it } from 'vitest'
import { cutFloors, makeCut, pointAt, spansOf } from '../src/features/section/sectionGeometry'
import { solve } from '../src/designs/solve'
import { DEFAULT_ASSUMPTIONS } from '../src/rules/yor9'
import type { Floor, Ring } from '../src/rules/types'

// A 40 × 30 m plot. Edge 0 runs along y = 0 and faces the road.
const plot: Ring = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 30 }, { x: 0, y: 30 }]
const box = (x0: number, y0: number, x1: number, y1: number): Ring => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]

describe('section cut', () => {
  it('cuts at right angles to the road edge, into the plot', () => {
    const cut = makeCut(plot, 0, 0.5)
    expect(cut.inward.x).toBeCloseTo(0)
    expect(cut.inward.y).toBeCloseTo(1)
    expect(cut.at).toBeCloseTo(20)
    expect(spansOf([plot], cut)).toEqual([[0, 30]])
  })

  it('works for a clockwise plot too', () => {
    const reversed = [...plot].reverse() // edge 2 is now the road edge, drawn the other way
    const cut = makeCut(reversed, 2, 0.5)
    expect(cut.inward.y).toBeCloseTo(1)
    const [span] = spansOf([reversed], cut)
    expect(span[0]).toBeCloseTo(0)
    expect(span[1]).toBeCloseTo(30)
  })

  it('measures setbacks from the road edge and cuts out holes', () => {
    const cut = makeCut(plot, 0, 0.5)
    const floors: Floor[] = [
      { index: 1, bottom: 0, top: 3, parking: true, area: 0, polys: [{ outer: box(5, 6, 35, 26), holes: [box(15, 12, 25, 18)] }] },
    ]
    const [floor] = cutFloors(floors, cut)
    expect(floor.parking).toBe(true)
    expect(floor.spans.map(([a, b]) => [+a.toFixed(6), +b.toFixed(6)])).toEqual([[6, 12], [18, 26]])
  })

  it('misses a floor that the cut does not cross', () => {
    const cut = makeCut(plot, 0, 0)
    const [floor] = cutFloors([{ index: 1, bottom: 0, top: 3, parking: false, area: 0, polys: [{ outer: box(20, 5, 30, 10), holes: [] }] }], cut)
    expect(floor.spans).toEqual([])
  })

  it('passes through a given point and keeps inside the plot', () => {
    expect(makeCut(plot, 0, undefined, { x: 12, y: 9 }).at).toBeCloseTo(12)
    expect(makeCut(plot, 0, undefined, { x: 99, y: 9 }).at).toBeCloseTo(39.5)
    const p = pointAt(makeCut(plot, 0, 0.5), 10)
    expect(p.x).toBeCloseTo(20)
    expect(p.y).toBeCloseTo(10)
  })

  it('shows the setback of the allowed space of a solved plot', () => {
    const result = solve({ plot, roads: [{ edge: 0, width: 8 }], type: 'condo', bigUnits: false, station: false, assumptions: DEFAULT_ASSUMPTIONS })
    if (!result.ok) throw new Error(result.reason)
    const ground = cutFloors(result.envelopes.low.floors, makeCut(plot, 0, 0.5))[0]
    // The allowed space starts behind the road edge and ends before the back edge.
    expect(ground.spans[0][0]).toBeGreaterThan(0)
    expect(ground.spans[ground.spans.length - 1][1]).toBeLessThan(30)
  })
})
