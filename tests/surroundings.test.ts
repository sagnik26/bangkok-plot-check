/** The surroundings try each request a second time before they fail. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadSurroundings } from '../src/site/surroundings'

const TILEJSON = { tiles: ['https://tiles.test/{z}/{x}/{y}.pbf'] }

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('loadSurroundings', () => {
  it('tries a failed request once more', async () => {
    vi.useFakeTimers()
    const seen = new Map<string, number>()
    vi.stubGlobal('fetch', async (url: string) => {
      const n = (seen.get(url) ?? 0) + 1
      seen.set(url, n)
      // Each first request fails, as when the tile server is slow.
      if (n === 1) throw new Error('timeout')
      if (url.endsWith('/planet')) return new Response(JSON.stringify(TILEJSON))
      return new Response(new ArrayBuffer(0))
    })
    const result = loadSurroundings([100.5238, 13.6932])
    await vi.runAllTimersAsync()
    await expect(result).resolves.toEqual({ buildings: [], roads: [] })
    expect([...seen.values()].every((n) => n === 2)).toBe(true)
  })

  it('fails after the second try, so that the Retry button shows', async () => {
    vi.useFakeTimers()
    let calls = 0
    vi.stubGlobal('fetch', async () => {
      calls++
      throw new Error('offline')
    })
    const result = loadSurroundings([100.6, 13.8])
    const settled = result.catch((e: Error) => e)
    await vi.runAllTimersAsync()
    expect(await settled).toBeInstanceOf(Error)
    expect(calls).toBe(2)
  })
})
