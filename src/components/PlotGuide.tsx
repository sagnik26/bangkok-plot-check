/** Tells the user what is missing before a building can show, and why. */
import { useEffect, useMemo, useState } from 'react'
import { useSolved } from '../state/solver'
import { useStore } from '../state/store'
import { useSurroundings } from '../state/surroundings'
import { makeFrame, toLocal } from '../geometry/project'
import { outlineProblem, ringArea } from '../geometry/measure'
import { zoneCheck } from '../site/zones'
import { longestEdge, moveIntoZone, trimToZone, untangle } from '../site/autofix'
import { area, plural } from './format'

type Step = { label: string; state: 'ok' | 'bad' | 'todo'; help?: string }
/** An automatic fix. It runs only on a click, because some fixes take a moment to calculate. */
type Fix = { label: string; hint: string; run: () => string | null }

const SMALL_PLOT = 600

export function useGuide() {
  const s = useStore()
  const { ring, zone, result } = useSolved()
  if (!s.plot || !ring) return null
  const steps: Step[] = []
  let action: { label: string; run: () => void } | null = null
  let fix: Fix | null = null
  const plot = s.plot

  const shape = outlineProblem(ring)
  steps.push(shape ? { label: 'A valid outline', state: 'bad', help: `${shape} Click "Draw again".` } : { label: 'A valid outline', state: 'ok' })
  if (shape)
    fix = {
      label: 'Auto-fix the outline',
      hint: 'Puts the corners in order around the plot, so that no lines cross.',
      run: () => {
        const fixed = untangle(plot)
        if (!fixed) return 'The tool cannot fix this outline. Click "Draw again".'
        s.fixPlot(fixed, 'The corners are now in order, so no lines cross.')
        return null
      },
    }

  const inside = zone?.status === 'inside'
  if (!shape) {
    if (zone?.status === 'outside') {
      steps.push({ label: 'Inside a brown ย.9 area', state: 'bad', help: 'The plot is outside zone ย.9. The tool has rules only for the brown areas on the map.' })
      const target = zone.nearest
      action = { label: 'Go to the nearest ย.9 area', run: () => s.moveTo([target, target]) }
      fix = {
        label: 'Auto-fix: move the plot into ย.9',
        hint: 'Moves the same shape to the nearest place inside a brown area.',
        run: () => {
          const moved = moveIntoZone(plot, target)
          if (!moved) return 'The tool found no place for this shape in ย.9. Draw a plot inside a brown area.'
          s.fixPlot(moved, 'The plot moved into the nearest ย.9 area. Its shape did not change.')
          return null
        },
      }
    } else if (zone?.status === 'partial')
    {
      steps.push({ label: 'Inside a brown ย.9 area', state: 'bad', help: 'Part of the plot is outside the brown area. Drag the corners inside it.' })
      fix = {
        label: 'Auto-fix: keep the part inside ย.9',
        hint: 'Cuts the plot at the zone edge and keeps the largest part inside.',
        run: () => {
          const part = trimToZone(plot)
          if (!part) return 'The part inside ย.9 is too small to use. Drag the corners inside the brown area.'
          s.fixPlot(part, 'The plot now ends at the ย.9 edge.')
          return null
        },
      }
    }
    else steps.push({ label: 'Inside a brown ย.9 area', state: inside ? 'ok' : 'todo' })
  }

  if (!shape && inside) {
    if (!s.roads.length && s.roadSearch !== 'searching')
      fix = {
        label: 'Auto-fix: use the longest edge as a road',
        hint: 'Marks the longest edge as an 8 m road. Check the edge and the width.',
        run: () => {
          s.fixRoad(longestEdge(plot), 'The longest edge is now an assumed 8 m road. Check it.')
          return null
        },
      }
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
  return { steps, action, fix, ready }
}

/** Short title of the card: also the text of the small button that opens it again. */
export const guideTitle = (guide: NonNullable<ReturnType<typeof useGuide>>) =>
  guide.steps.find((x) => x.state !== 'ok')?.state === 'bad' ? '⚠ No building yet' : 'One more step'

export function PlotGuide({ compact = false, onClose }: { compact?: boolean; onClose?: () => void }) {
  const guide = useGuide()
  const lastFix = useStore((x) => x.lastFix)
  const undoFix = useStore((x) => x.undoFix)
  const [failed, setFailed] = useState<string | null>(null)
  const fixLabel = guide?.fix?.label
  useEffect(() => setFailed(null), [fixLabel])

  if (!guide) return null
  if (guide.ready) return lastFix ? <FixNote why={lastFix.why} undo={undoFix} /> : null
  const problem = guide.steps.find((x) => x.state !== 'ok')
  return (
    <div className={`guide guide-pop ${problem?.state === 'bad' ? 'warn' : ''}`} role="status">
      <div className="guide-title-row">
        <strong>{guideTitle(guide)}</strong>
        {onClose && <button className="ghost" onClick={onClose} aria-label="Close this message" title="Close. A small button opens it again.">✕</button>}
      </div>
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
      {failed && <p className="guide-failed">{failed}</p>}
      {(guide.fix || guide.action) && (
        <div className="guide-actions">
          {guide.fix && !failed && (
            <button className="primary" title={guide.fix.hint} onClick={() => setFailed(guide.fix!.run())}>
              <span aria-hidden>✦</span> {guide.fix.label}
            </button>
          )}
          {guide.action && <button className={guide.fix && !failed ? '' : 'primary'} onClick={guide.action.run}>{guide.action.label}</button>}
        </div>
      )}
      {lastFix && <button className="link guide-undo" onClick={undoFix}>Undo the last auto-fix</button>}
    </div>
  )
}

/** After an auto-fix: say what changed, with Undo. It closes by itself after a few seconds. */
function FixNote({ why, undo }: { why: string; undo: () => void }) {
  const [open, setOpen] = useState(true)
  useEffect(() => {
    setOpen(true)
    const t = setTimeout(() => setOpen(false), 8000)
    return () => clearTimeout(t)
  }, [why])
  if (!open) return null
  return (
    <div className="guide guide-pop fix-note" role="status">
      <span>✓ {why}</span>
      <button className="link" onClick={undo}>Undo</button>
      <button className="link" aria-label="Close" onClick={() => setOpen(false)}>✕</button>
    </div>
  )
}

/** Live check of the outline while the user draws. Clicks go through it to the map. */
export function DrawGuide({ low = false, touch = false }: { low?: boolean; touch?: boolean }) {
  const drawing = useStore((s) => s.drawing)
  const onPlot = useSurroundings((s) => s.drawing?.conflicts)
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
    <div className={`draw-note ${low ? 'low' : ''}`} role="status">
      {touch
        ? <p>{drawing.length < 3 ? 'Tap inside a brown area to add each corner.' : 'Tap the first corner or Finish.'}</p>
        : <p>{drawing.length < 3 ? 'Click inside a brown area to add each corner.' : 'Click the first corner or double-click to finish.'} Backspace undoes. Escape cancels.</p>}
      {check && <p className={check.warn ? 'warn' : 'ok'}>{check.warn ? `⚠ ${check.warn}` : `✓ ${check.ok}`} {check.size}</p>}
      {onPlot?.publicRoad && <p className="warn">⚠ A {onPlot.publicRoad.name} crosses this shape.</p>}
      {Boolean(onPlot?.count) && <p className="warn">⚠ Covers {plural(onPlot!.count, 'existing building')}.</p>}
    </div>
  )
}
