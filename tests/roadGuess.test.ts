import { describe, expect, it } from 'vitest'
import { DEMOS } from '../src/site/demos'
import { guessRoads } from '../src/site/roadGuess'
import type { Surroundings } from '../src/site/surroundings'
import type { LngLat } from '../src/rules/types'
import a from '../constants/data/surroundings/a.json'
import c from '../constants/data/surroundings/c.json'

// 1 m in degrees near Bangkok (13.7° N), close enough for a test.
const M_LAT = 1 / 110_600
const M_LNG = 1 / 108_100
const at = (x: number, y: number): LngLat => [100.5 + x * M_LNG, 13.7 + y * M_LAT]
const square: LngLat[] = [at(0, 0), at(40, 0), at(40, 40), at(0, 40)] // edge 0 is the south edge
const box = (x0: number, y0: number, x1: number, y1: number) => [[at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1), at(x0, y0)]]

describe('road guess', () => {
  it('finds a road along one edge and gives its class width', () => {
    const data: Surroundings = { buildings: [], roads: [{ kind: 'tertiary', line: [at(-50, -6), at(90, -6)] }] }
    expect(guessRoads(square, data)).toEqual([{ edge: 0, width: 12, guess: 'local road' }])
  })

  it('ignores a road far away, one at right angles and one inside the plot', () => {
    const data: Surroundings = {
      buildings: [],
      roads: [
        { kind: 'minor', line: [at(-50, -60), at(90, -60)] },
        { kind: 'minor', line: [at(20, -5), at(20, -80)] },
        { kind: 'minor', line: [at(5, 20), at(35, 20)] },
        { kind: 'service', line: [at(50, -4), at(50, 44)] },
      ],
    }
    expect(guessRoads(square, data)).toEqual([])
  })

  it('ignores a road behind a row of buildings', () => {
    const data: Surroundings = {
      buildings: [{ height: 9, rings: box(-10, -14, 50, -2) }],
      roads: [{ kind: 'minor', line: [at(-50, -18), at(90, -18)] }],
    }
    expect(guessRoads(square, data)).toEqual([])
  })

  it('finds two roads on a corner plot, in either drawing direction', () => {
    const data: Surroundings = {
      buildings: [],
      roads: [
        { kind: 'minor', line: [at(-50, -5), at(90, -5)] },
        { kind: 'secondary', line: [at(48, -50), at(48, 90)] },
      ],
    }
    expect(guessRoads(square, data).map((r) => r.edge)).toEqual([0, 1])
    const reversed = [...square].reverse() // edges: 0 north, 1 east, 2 south, 3 west
    expect(guessRoads(reversed, data).map((r) => [r.edge, r.width])).toEqual([[1, 16], [2, 8]])
  })

  it('finds the marked road edges of both demo plots in the saved map data', () => {
    const [demoA, demoC] = DEMOS
    const edgesA = guessRoads(demoA.ring, a as unknown as Surroundings).map((r) => r.edge)
    const edgesC = guessRoads(demoC.ring, c as unknown as Surroundings).map((r) => r.edge)
    expect(edgesA).toEqual(demoA.roads.map((r) => r.edge))
    expect(edgesC).toEqual(demoC.roads.map((r) => r.edge))
  })
})
