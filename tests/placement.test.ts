/** The card on the map never hides a corner of the plot. */
import { describe, expect, it } from 'vitest'
import { freePlace, hits } from '../src/features/map/placement'

const screen = { width: 390, height: 600, left: 0, right: 0, bottom: 0 }
const card = { width: 300, height: 150 }

describe('freePlace', () => {
  it('uses the bottom when it is free', () => {
    const at = freePlace(card, screen, [{ x: 200, y: 200 }])!
    expect(at.top).toBeGreaterThan(300)
  })
  it('goes to the top when a corner is at the bottom', () => {
    const corners = [{ x: 200, y: 480 }]
    const at = freePlace(card, screen, corners)!
    expect(at.top).toBeLessThan(100)
    expect(hits(at, corners)).toBe(false)
  })
  it('gives no place when each place hides a corner', () => {
    expect(freePlace(card, screen, [{ x: 200, y: 480 }, { x: 200, y: 120 }])).toBeNull()
  })
  it('stays out of the space that a panel covers', () => {
    const at = freePlace(card, { ...screen, width: 1000, left: 324 }, [])!
    expect(at.left).toBeGreaterThanOrEqual(324)
  })
})
