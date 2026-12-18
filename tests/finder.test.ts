/** The plot search on the real data file, and the place search. */
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeFrame, toLocal } from '../src/geometry/project'
import { dist, outlineProblem, ringArea } from '../src/geometry/measure'
import { findPlots, MAX_MATCHES, NEAR_RADIUS, UNIT_M2 } from '../src/site/finder'
import { readOpenGround, type OpenGround } from '../src/site/openGround'
import { findPlaces } from '../src/site/places'
import { zoneCheck } from '../src/site/zones'
import { useStore } from '../src/state/store'
import type { LngLat, Pt } from '../src/rules/types'

const raw = gunzipSync(readFileSync(new URL('../constants/data/open-ground.bin', import.meta.url)))
const ground = readOpenGround(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer)
const local = (ring: LngLat[]) => {
  const f = makeFrame(ring)
  return ring.map((p) => toLocal(f, p))
}
const centre = (r: LngLat[]): LngLat => [(r[0][0] + r[2][0]) / 2, (r[0][1] + r[2][1]) / 2]

/** One road along the x axis, and free ground where the test says. */
const field = (free: (p: Pt) => boolean, kind = 'minor'): OpenGround => ({
  frame: makeFrame([[100.55, 13.75]]),
  cell: 2,
  roads: [{ a: { x: -100, y: 0 }, b: { x: 100, y: 0 }, kind, name: 'Soi Test' }],
  isFree: (x, y) => free({ x, y }),
})

describe('findPlots on the real data', () => {
  const sizes = [400, 800, 1600]
  it.each(sizes)('gives plots of %d m² that are in ย.9, usable and apart', (size) => {
    const { matches } = findPlots({ near: null, size, minRoad: 0 }, ground)
    expect(matches.length).toBeGreaterThan(3)
    for (const m of matches) {
      expect(outlineProblem(local(m.ring))).toBeNull()
      expect(Math.abs(ringArea(local(m.ring)) / size - 1)).toBeLessThan(0.01)
      expect(zoneCheck(m.ring).status).toBe('inside')
    }
  })

  it('stops at the maximum and says that there are more', () => {
    const found = findPlots({ near: null, size: 400, minRoad: 0 }, ground)
    expect(found.matches).toHaveLength(MAX_MATCHES)
    expect(found.more).toBe(true)
  })

  it('searches near a place, the nearest first', () => {
    const near = centre(findPlots({ near: null, size: 800, minRoad: 0 }, ground).matches[0].ring)
    const { matches } = findPlots({ near, size: 800, minRoad: 0 }, ground)
    const away = matches.map((m) => m.away!)
    expect(away[0]).toBeLessThan(40)
    expect(away).toEqual([...away].sort((a, b) => a - b))
    expect(Math.max(...away)).toBeLessThanOrEqual(NEAR_RADIUS)
  })

  it('uses only roads of the requested width', () => {
    const { matches } = findPlots({ near: null, size: 400, minRoad: 16 }, ground)
    expect(matches.length).toBeGreaterThan(0)
    expect(matches.every((m) => m.road.width >= 16)).toBe(true)
  })
})

describe('findPlots rules', () => {
  const input = { near: null, size: 400, minRoad: 0 }
  it('finds nothing when all ground is used', () => {
    expect(findPlots(input, field(() => false))).toEqual({ matches: [], more: false })
  })

  it('puts no part of a plot on used ground or on the road', () => {
    const g = field((p) => p.y > 4 && p.x > 10 && p.x < 60)
    const { matches } = findPlots(input, g)
    expect(matches.length).toBeGreaterThan(0)
    for (const m of matches)
      for (const p of m.ring.map((q) => toLocal(g.frame, q))) {
        expect(p.y).toBeGreaterThan(4)
        expect(p.x).toBeGreaterThan(9.9)
        expect(p.x).toBeLessThan(60.1)
      }
    for (const [i, m] of matches.entries())
      for (const other of matches.slice(i + 1)) expect(dist(toLocal(g.frame, centre(m.ring)), toLocal(g.frame, centre(other.ring)))).toBeGreaterThan(20)
  })

  it('does not accept a plot with a small building in the middle', () => {
    expect(findPlots(input, field((p) => p.y > 4 && p.y < 26 && p.x > 0 && p.x < 22 && Math.hypot(p.x - 11, p.y - 14) > 3)).matches).toEqual([])
  })

  it('knows the size units', () => {
    expect(100 * UNIT_M2.wah).toBe(400)
    expect(10_000 * UNIT_M2.sqft).toBeCloseTo(929.03, 2)
  })
})

describe('takePlot', () => {
  it('keeps the old plot for Undo', () => {
    vi.stubGlobal('fetch', async () => { throw new Error('offline') })
    const old: LngLat[] = [[100.55, 13.75], [100.551, 13.75], [100.551, 13.751]]
    useStore.setState({ plot: old, roads: [{ edge: 0, width: 12 }] })
    useStore.getState().takePlot([[100.56, 13.76], [100.561, 13.76], [100.561, 13.761]], 'test')
    expect(useStore.getState().plot![0]).toEqual([100.56, 13.76])
    useStore.getState().undoFix()
    expect(useStore.getState().plot).toEqual(old)
    expect(useStore.getState().roads).toEqual([{ edge: 0, width: 12 }])
  })
})

describe('findPlaces', () => {
  afterEach(() => vi.unstubAllGlobals())
  const answer = (features: unknown[]) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ features }))))

  it('returns names once, with a place', async () => {
    const f = { geometry: { coordinates: [100.57, 13.72] }, properties: { name: 'Thong Lo', street: 'Sukhumvit Road', district: 'Khlong Toei' } }
    answer([f, f, { geometry: { coordinates: [1, 2] }, properties: {} }])
    expect(await findPlaces('Thong Lo & more')).toEqual([{ name: 'Thong Lo', detail: 'Sukhumvit Road, Khlong Toei', at: [100.57, 13.72] }])
    const url = new URL(vi.mocked(fetch).mock.calls[0][0] as string)
    expect(url.searchParams.get('q')).toBe('Thong Lo & more')
  })

  it('fails when the service fails', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 503 }))
    await expect(findPlaces('x')).rejects.toThrow('503')
  })
})
