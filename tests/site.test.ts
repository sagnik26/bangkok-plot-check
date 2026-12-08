import { beforeEach, describe, expect, it } from 'vitest'
import { DEMOS } from '../src/site/demos'
import { useStore } from '../src/state/store'
import { zoneCheck } from '../src/site/zones'
import type { LngLat } from '../src/rules/types'

const square = ([lng, lat]: LngLat, size = 0.0004): LngLat[] => [
  [lng, lat], [lng + size, lat], [lng + size, lat + size], [lng, lat + size],
]

describe('zone check', () => {
  it('accepts both demo plots', () => {
    expect(zoneCheck(DEMOS[0].ring)).toEqual({ status: 'inside', name: 'ย.9-30' })
    expect(zoneCheck(DEMOS[1].ring)).toEqual({ status: 'inside', name: 'ย.9-10' })
  })
  it('rejects a large shape that crosses the boundary', () => {
    expect(zoneCheck(square([100.5243, 13.693], 0.05)).status).toBe('partial')
  })
  it('offers a ย.9 place for a plot far outside, and that place is inside', () => {
    const far = zoneCheck(square([100.75, 13.9]))
    expect(far.status).toBe('outside')
    if (far.status !== 'outside') return
    expect(zoneCheck(square(far.nearest, 0.00002)).status).not.toBe('outside')
  })
})

describe('road edges follow the corners', () => {
  const ring = square([100.524, 13.693])
  beforeEach(() => useStore.setState({ plot: ring, roads: [{ edge: 1, width: 12 }, { edge: 3, width: 8 }] }))
  const edges = () => useStore.getState().roads.map((r) => [r.edge, r.width])

  it('keeps both halves when a road edge is split', () => {
    useStore.getState().insertCorner(1, [100.5245, 13.6932])
    expect(edges()).toEqual([[1, 12], [2, 12], [4, 8]])
  })
  it('shifts later edges when a corner is added before them', () => {
    useStore.getState().insertCorner(0, [100.5242, 13.6929])
    expect(edges()).toEqual([[2, 12], [4, 8]])
  })
  it('merges edges when a corner is removed', () => {
    useStore.getState().removeCorner(2) // joins edge 1 (road) and edge 2
    expect(edges()).toEqual([[1, 12], [2, 8]])
  })
  it('handles removal of the first corner', () => {
    useStore.getState().removeCorner(0) // joins edge 3 (road) and edge 0
    expect(edges()).toEqual([[0, 12], [2, 8]])
  })
  it('never goes below three corners', () => {
    useStore.getState().removeCorner(0)
    useStore.getState().removeCorner(0)
    expect(useStore.getState().plot).toHaveLength(3)
  })
})
