import { describe, expect, it } from 'vitest'
import { advance, needsFix, stepIndex, STEPS, type GuideContext } from '../src/state/tour/steps'

const base: GuideContext = {
  drawing: false, drawingPoints: 0, hasPlot: false, plotReady: false, plotProblem: null,
  roads: 0, roadSearch: 'idle', limit: null, passingDesigns: 0, type: 'condo',
}

describe('guide', () => {
  it('moves on from "Start a plot" when the drawing starts', () => {
    const i = stepIndex('draw')
    expect(advance(i, base)).toBe(i)
    expect(advance(i, { ...base, drawing: true })).toBe(i + 1)
  })

  it('waits on "Click each corner" until a usable plot is finished', () => {
    const i = stepIndex('corners')
    expect(advance(i, { ...base, drawing: true, drawingPoints: 2 })).toBe(i)
    expect(advance(i, { ...base, hasPlot: true, plotProblem: 'The plot is outside zone ย.9.' })).toBe(i)
    expect(advance(i, { ...base, hasPlot: true, plotReady: true })).toBe(i + 1)
  })

  it('goes back to "Start a plot" when the user cancels the drawing', () => {
    const i = stepIndex('corners')
    expect(advance(i, base)).toBe(i - 1)
  })

  it('lets a replay keep a usable plot on "Start a plot"', () => {
    const step = STEPS[stepIndex('draw')]
    expect(step.canNext?.(base)).toBe(false)
    expect(step.canNext?.({ ...base, hasPlot: true, plotReady: true })).toBe(true)
  })

  it('allows Next on "Check the roads" only with a road', () => {
    const step = STEPS[stepIndex('roads')]
    expect(step.canNext?.(base)).toBe(false)
    expect(step.canNext?.({ ...base, roads: 1 })).toBe(true)
  })

  it('gives each step a title and text, and has look steps that never move by themselves', () => {
    for (const [i, s] of STEPS.entries()) {
      expect(s.title.length).toBeGreaterThan(0)
      expect(s.body(base).length).toBeGreaterThan(0)
      if (s.kind === 'look' && !s.back) expect(advance(i, { ...base, drawing: true, plotReady: true, roads: 2 })).toBe(i)
    }
  })
})

describe('guide auto-fix', () => {
  it('fixes a finished plot with a problem on "Click each corner" only', () => {
    const i = stepIndex('corners')
    const bad = { ...base, hasPlot: true, plotProblem: 'The plot is outside zone ย.9.' }
    expect(needsFix(i, bad)).toBe(true)
    expect(needsFix(i, { ...bad, drawing: true })).toBe(false)
    expect(needsFix(i, { ...base, hasPlot: true, plotReady: true })).toBe(false)
    expect(needsFix(stepIndex('roads'), bad)).toBe(false)
  })
})
