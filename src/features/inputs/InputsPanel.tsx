import { useState } from 'react'
import { useFinder } from '../../state/finder'
import { useSolved } from '../../state/solver'
import { STEPS } from '../../state/tour/steps'
import { MAX_OWN_FLOORS, useStore } from '../../state/store'
import { outlineProblem, ringArea } from '../../geometry/measure'
import { DEFAULT_ASSUMPTIONS } from '../../rules/yor9'
import { COST_SOURCE } from '../../rules/costs'
import type { OwnRates } from '../../designs/value'
import type { Assumptions, BuildingType } from '../../rules/types'
import { NumberField } from '../../components/NumberField'
import { Panel } from '../../components/Panel'
import { area } from '../../components/format'
import { FIRST_MIX, MixEditor } from './MixEditor'

const ASSUMPTIONS: { key: keyof Assumptions; label: string; min: number; max: number; step: number; unit: string; only?: BuildingType }[] = [
  { key: 'condoFloor', label: 'Condo floor height', min: 2.6, max: 6, step: 0.1, unit: 'm' },
  { key: 'officeFloor', label: 'Office floor height', min: 3, max: 6, step: 0.1, unit: 'm' },
  { key: 'parkingFloor', label: 'Parking floor height', min: 2.4, max: 5, step: 0.1, unit: 'm' },
  { key: 'parkingSpaceArea', label: 'Area per parking space', min: 20, max: 50, step: 1, unit: 'm²' },
  { key: 'minWidth', label: 'Narrowest part to build on', min: 4, max: 20, step: 0.5, unit: 'm' },
  { key: 'condoShare', label: 'Homes, share of the floor', min: 30, max: 100, step: 1, unit: '%', only: 'condo' },
  { key: 'officeShare', label: 'Office rooms, share of the floor', min: 30, max: 100, step: 1, unit: '%', only: 'office' },
]

const RATES: { key: keyof OwnRates; label: string }[] = [
  { key: 'useLow', label: 'Use floors, low' },
  { key: 'useHigh', label: 'Use floors, high' },
  { key: 'parkingLow', label: 'Parking floors, low' },
  { key: 'parkingHigh', label: 'Parking floors, high' },
]
const NO_RATES: OwnRates = { useLow: null, useHigh: null, parkingLow: null, parkingHigh: null }

/**
 * One step of the panel. A finished step folds into one line with its summary and an Edit button.
 * Help shows only for the open step.
 */
function Step({ n, title, done, folded, summary, onEdit, onDone, children, tour }: {
  n: number
  title: string
  done: boolean
  folded?: boolean
  summary?: React.ReactNode
  onEdit?: () => void
  onDone?: () => void
  children?: React.ReactNode
  tour?: string
}) {
  if (folded)
    return (
      <section className="step folded" data-tour={tour}>
        <h3>
          <b className="done">✓</b>
          <span className="step-title">{title}</span>
          <span className="step-summary">{summary}</span>
          <button className="link" onClick={onEdit} aria-label={`Edit: ${title}`}>Edit</button>
        </h3>
      </section>
    )
  return (
    <section className="step" data-tour={tour}>
      <h3>
        <b className={done ? 'done' : ''}>{done ? '✓' : n}</b>
        <span className="step-title">{title}</span>
        {done && onDone && <button className="link" onClick={onDone}>Done</button>}
      </h3>
      {children}
    </section>
  )
}

export function InputsPanel() {
  const s = useStore()
  const { ring, zone } = useSolved()
  const findPlot = useFinder((f) => f.show)
  const assumed = ASSUMPTIONS.some((a) => s.assumptions[a.key] !== DEFAULT_ASSUMPTIONS[a.key])
  const changed = assumed || s.maxFloors !== null || s.mix !== null || s.rates !== null
  const plotOk = Boolean(s.plot && ring && !outlineProblem(ring))
  // Steps that the user opened again with Edit. The tour opens the step that it points at.
  const [editing, setEditing] = useState({ plot: false, roads: false })
  const tourStep = s.guide !== null ? STEPS[s.guide]?.id : null
  const edit = (key: keyof typeof editing, open: boolean) => setEditing((e) => ({ ...e, [key]: open }))
  const zoneText = zone?.status === 'inside' ? zone.name : zone?.status === 'partial' ? 'crosses the ย.9 edge' : 'outside ย.9'
  const plotFolded = plotOk && !s.drawing && !editing.plot && tourStep !== 'draw' && tourStep !== 'corners'
  const guessed = s.roads.some((r) => r.guess)
  const widths = [...new Set(s.roads.map((r) => r.width))].map((w) => `${w} m`).join(', ')
  const roadsFolded = s.roads.length > 0 && !editing.roads && tourStep !== 'roads'

  return (
    <Panel tour="left" side="left" title="Your plot" open={s.leftOpen} onToggle={() => s.set({ leftOpen: !s.leftOpen })}>
      {!s.drawing && s.guide === null && (
        <button className="find-open" onClick={findPlot}><span aria-hidden>⌕</span>Find a place or a plot</button>
      )}
      <Step n={1} title="Plot" done={plotOk} folded={plotFolded} onEdit={() => edit('plot', true)} onDone={() => edit('plot', false)}
        summary={ring ? `${area(ringArea(ring))} · ${zoneText}` : null}>
        {s.drawing ? (
          <>
            <p className="hint">Click the map at each corner. Click the first corner to finish.</p>
            <div className="row">
              <button className="primary" disabled={s.drawing.length < 3} onClick={s.finishDrawing}>Finish</button>
              <button onClick={s.cancelDrawing}>Cancel</button>
            </div>
          </>
        ) : (
          <>
            {plotOk && ring ? (
              <p className="summary">{area(ringArea(ring))} · {zoneText}</p>
            ) : (
              <p className="hint">Draw inside a brown area on the map.</p>
            )}
            <div className="row">
              <button className={s.plot ? '' : 'primary'} onClick={s.startDrawing} data-tour="draw">{s.plot ? 'Draw again' : 'Draw a plot'}</button>
              {s.plot && <button className="ghost" onClick={s.clear}>Clear</button>}
            </div>
            {s.plot && <p className="hint small">Drag a corner to change the shape. Drag a small edge dot to add a corner.</p>}
          </>
        )}
      </Step>

      <Step n={2} title="Roads" done={s.roads.length > 0} tour="roads" folded={roadsFolded} onEdit={() => edit('roads', true)} onDone={() => edit('roads', false)}
        summary={<>{s.roads.length} road{s.roads.length === 1 ? '' : 's'} · {widths}{guessed && <em className="warn-text"> · guessed, check</em>}</>}>
        {s.roadSearch === 'searching' && !s.roads.length && <p className="hint">Looking for public roads next to the plot in the map data…</p>}
        {s.roadSearch === 'none' && !s.roads.length && <p className="hint warn-text">The map data shows no public road next to the plot. Click the plot edge that faces a road.</p>}
        {s.roadSearch === 'failed' && !s.roads.length && <p className="hint warn-text">The map data did not load. Click the plot edge that faces a road.</p>}
        {!s.roads.length && (s.roadSearch === 'idle' || s.roadSearch === 'found') && <p className="hint">Click each plot edge on the map that faces a road. It turns orange.</p>}
        {s.roads.map((r, i) => (
          <div key={r.edge}>
            <div className="road">
              <NumberField label={`Road ${i + 1} width`} value={r.width} min={3} max={100} step={0.5} unit="m" onChange={(v) => s.setRoadWidth(r.edge, v)} />
              <button className="ghost" onClick={() => s.toggleRoad(r.edge)} aria-label={`Remove road ${i + 1}`} title="Remove">✕</button>
            </div>
            {r.guess && <p className="guess-note">Guessed from the map: {r.guess}. Check the edge and enter the real width.</p>}
          </div>
        ))}
        {s.roads.length > 0 && <p className="hint small">Click an edge on the map to add or remove a road.{s.demo ? ' Example widths are estimates.' : ''}</p>}
        {s.plot && !s.demo && s.roadSearch !== 'searching' && (
          <button className="ghost small-btn" onClick={() => void s.findRoads()}>Guess the roads again</button>
        )}
      </Step>

      <section className="step inline" data-tour="building">
        <h3><span className="step-title">Building</span></h3>
        <div className="segmented" role="group" aria-label="Building type">
          <button aria-pressed={s.type === 'condo'} onClick={() => s.set({ type: 'condo' })}>Condo</button>
          <button aria-pressed={s.type === 'office'} onClick={() => s.set({ type: 'office' })}>Office</button>
        </div>
      </section>

      <details className="more">
        <summary><span aria-hidden>⚙</span> Options{changed ? ' (changed)' : ''}</summary>
        <NumberField label="Maximum floors" min={1} max={MAX_OWN_FLOORS} step={1} unit="" placeholder="none" value={s.maxFloors}
          onChange={(v) => s.set({ maxFloors: v })} onClear={() => s.set({ maxFloors: null })} />
        <p className="hint small">Your own limit, with the parking floors. The law still applies.</p>
        {s.type === 'condo' ? (
          <>
            {!s.mix && (
              <label className="check">
                <input type="checkbox" checked={s.bigUnits} onChange={(e) => s.set({ bigUnits: e.target.checked })} />
                Units of 60 m² or larger (need more parking)
              </label>
            )}
            <label className="check">
              <input type="checkbox" checked={s.mix !== null} onChange={(e) => s.set({ mix: e.target.checked ? FIRST_MIX : null })} />
              Set a mix of unit sizes
            </label>
            {s.mix && <MixEditor mix={s.mix} onChange={(mix) => s.set({ mix })} />}
          </>
        ) : (
          <label className="check">
            <input type="checkbox" checked={s.station} onChange={(e) => s.set({ station: e.target.checked })} />
            Rail station within 500 m (allows a larger office)
          </label>
        )}
        <p className="hint small">Assumptions, not law:</p>
        {ASSUMPTIONS.filter((a) => !a.only || a.only === s.type).map((a) => (
          <NumberField key={a.key} label={a.label} min={a.min} max={a.max} step={a.step} unit={a.unit} value={s.assumptions[a.key]} onChange={(v) => s.set({ assumptions: { ...s.assumptions, [a.key]: v } })} />
        ))}
        <p className="hint small">Construction cost, baht per m²:</p>
        <label className="check">
          <input type="checkbox" checked={s.rates !== null} onChange={(e) => s.set({ rates: e.target.checked ? NO_RATES : null })} />
          Use my own cost rates
        </label>
        {s.rates
          ? RATES.map((r) => (
              <NumberField key={r.key} label={r.label} min={0} max={1_000_000} step={100} unit="฿" placeholder="empty" value={s.rates![r.key]}
                onChange={(v) => s.set({ rates: { ...s.rates!, [r.key]: v } })} onClear={() => s.set({ rates: { ...s.rates!, [r.key]: null } })} />
            ))
          : <p className="hint small">Now: {COST_SOURCE.name}, {COST_SOURCE.date}. The rate depends on the number of floors.</p>}
        {changed && <button className="ghost" onClick={() => s.set({ assumptions: DEFAULT_ASSUMPTIONS, maxFloors: null, mix: null, rates: null })}>Reset options</button>}
      </details>
    </Panel>
  )
}

