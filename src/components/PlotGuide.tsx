/** Tells the user what is missing before a building can show, and why. */
import { useMemo } from 'react'
import { useSolved } from '../state/solver'
import { useStore } from '../state/store'
import { makeFrame, toLocal } from '../geometry/project'
import { outlineProblem, ringArea } from '../geometry/measure'
import { zoneCheck } from '../site/zones'
import { area } from './format'

type Step = { label: string; state: 'ok' | 'bad' | 'todo'; help?: string }

const SMALL_PLOT = 600

export function useGuide() {
  const s = useStore()
  const { ring, zone, result } = useSolved()
  if (!s.plot || !ring) return null
  const steps: Step[] = []
  let action: { label: string; run: () => void } | null = null

  const shape = outlineProblem(ring)
  steps.push(shape ? { label: 'A valid outline', state: 'bad', help: `${shape} Click "Draw again".` } : { label: 'A valid outline', state: 'ok' })

  const inside = zone?.status === 'inside'
  if (!shape) {
    if (zone?.status === 'outside') {
      steps.push({ label: 'Inside a brown ย.9 area', state: 'bad', help: 'The plot is outside zone ย.9. The tool has rules only for the brown areas on the map.' })
      const target = zone.nearest
      action = { label: 'Go to the nearest ย.9 area', run: () => s.moveTo([target, target]) }
    } else if (zone?.status === 'partial')
      steps.push({ label: 'Inside a brown ย.9 area', state: 'bad', help: 'Part of the plot is outside the brown area. Drag the corners inside it.' })
    else steps.push({ label: 'Inside a brown ย.9 area', state: inside ? 'ok' : 'todo' })
  }

  if (!shape && inside) {
    steps.push(s.roads.length
      ? { label: 'A road edge is marked', state: 'ok' }
      : {
          label: 'A road edge is marked',
          state: 'todo',
          help:
            s.roadSearch === 'searching'
              ? 'Looking for public roads next to the plot in the map data…'
              : s.roadSearch === 'none'
                ? 'The map data shows no public road next to the plot. Click the plot edge that faces a road. It turns orange.'
                : 'Click the plot edge that faces a road. It turns orange.',
        })
  }

  if (!shape && inside && s.roads.length && result?.ok) {
    const fits = result.designs.filter((d) => d.passes)
    if (!fits.length) {
      const small = ringArea(ring) < SMALL_PLOT
      steps.push({
        label: 'Large enough for a building',
        state: 'bad',
        help: `${result.designs[0].reason ?? ''} ${small ? `The plot is ${area(ringArea(ring))}. Plots under about ${SMALL_PLOT} m² rarely fit a building after the setbacks.` : 'Try a wider shape or a wider road.'}`,
      })
    } else steps.push({ label: 'Large enough for a building', state: 'ok' })
  } else if (!shape && inside && s.roads.length && result && !result.ok) {
    steps.push({ label: 'Large enough for a building', state: 'bad', help: result.reason })
  }

  const ready = steps.every((x) => x.state === 'ok') && steps.length >= 4
  return { steps, action, ready }
}

export function PlotGuide({ compact = false }: { compact?: boolean }) {
  const guide = useGuide()
  if (!guide || guide.ready) return null
  const problem = guide.steps.find((x) => x.state !== 'ok')
  return (
    <div className={`guide ${problem?.state === 'bad' ? 'warn' : ''}`} role="status">
      <strong>{problem?.state === 'bad' ? '⚠ No building yet' : 'One more step'}</strong>
      {!compact && (
        <ul>
          {guide.steps.map((x) => (
            <li key={x.label} className={x.state}>
              <span>{x.state === 'ok' ? '✓' : x.state === 'bad' ? '✕' : '○'}</span>
              {x.label}
            </li>
          ))}
        </ul>
      )}
      {problem?.help && <p>{problem.help}</p>}
      {guide.action && <button className="primary" onClick={guide.action.run}>{guide.action.label}</button>}
    </div>
  )
}

/** Live check of the outline while the user draws. */
export function DrawGuide() {
  const drawing = useStore((s) => s.drawing)
  const check = useMemo(() => {
    if (!drawing || drawing.length < 3) return null
    const frame = makeFrame(drawing)
    const local = drawing.map((p) => toLocal(frame, p))
    const problem = outlineProblem(local)
    if (problem) return { warn: problem, size: '' }
    const z = zoneCheck(drawing)
    const size = area(ringArea(local))
    if (z.status === 'outside') return { warn: 'This shape is outside the brown ย.9 area. The tool will show no building here.', size }
    if (z.status === 'partial') return { warn: 'Part of this shape is outside the brown ย.9 area.', size }
    if (ringArea(local) < SMALL_PLOT) return { warn: `Small plot. Under about ${SMALL_PLOT} m², a building rarely fits after the setbacks.`, size }
    return { ok: `Inside ${z.name}.`, size }
  }, [drawing])
  if (!drawing) return null
  return (
    <div className="draw-note">
      <p>{drawing.length < 3 ? 'Click inside a brown area to add each corner.' : 'Click the first corner or double-click to finish.'} Backspace undoes. Escape cancels.</p>
      {check && <p className={check.warn ? 'warn' : 'ok'}>{check.warn ? `⚠ ${check.warn}` : `✓ ${check.ok}`} {check.size}</p>}
    </div>
  )
}
