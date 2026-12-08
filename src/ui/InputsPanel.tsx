import { useSolved } from '../app/solver'
import { useStore } from '../app/store'
import { outlineProblem, ringArea } from '../geometry/measure'
import { DEFAULT_ASSUMPTIONS, LARGE, OPEN_SPACE_SHARE, YOR9 } from '../rules/yor9'
import type { Assumptions } from '../rules/types'
import { NumberField } from './NumberField'
import { Panel } from './Panel'
import { area } from './format'

const ASSUMPTIONS: { key: keyof Assumptions; label: string; min: number; max: number; step: number; unit: string }[] = [
  { key: 'condoFloor', label: 'Condo floor height', min: 2.6, max: 6, step: 0.1, unit: 'm' },
  { key: 'officeFloor', label: 'Office floor height', min: 3, max: 6, step: 0.1, unit: 'm' },
  { key: 'parkingFloor', label: 'Parking floor height', min: 2.4, max: 5, step: 0.1, unit: 'm' },
  { key: 'parkingSpaceArea', label: 'Area per parking space', min: 20, max: 50, step: 1, unit: 'm²' },
  { key: 'minWidth', label: 'Narrowest part to build on', min: 4, max: 20, step: 0.5, unit: 'm' },
]

function Step({ n, title, done, children, tour }: { n: number; title: string; done: boolean; children: React.ReactNode; tour?: string }) {
  return (
    <section className="step" data-tour={tour}>
      <h3><b className={done ? 'done' : ''}>{done ? '✓' : n}</b>{title}</h3>
      {children}
    </section>
  )
}

export function InputsPanel() {
  const s = useStore()
  const { ring, zone } = useSolved()
  const changed = ASSUMPTIONS.some((a) => s.assumptions[a.key] !== DEFAULT_ASSUMPTIONS[a.key])
  const plotOk = Boolean(s.plot && ring && !outlineProblem(ring))

  return (
    <Panel tour="left" side="left" title="Your plot" open={s.leftOpen} onToggle={() => s.set({ leftOpen: !s.leftOpen })}>
      <Step n={1} title="Draw the plot" done={plotOk}>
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
              <p className="summary">{area(ringArea(ring))} · {zone?.status === 'inside' ? zone.name : zone?.status === 'partial' ? 'crosses the ย.9 edge' : 'outside ย.9'}</p>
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

      <Step n={2} title="Mark the roads" done={s.roads.length > 0} tour="roads">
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

      <Step n={3} title="Choose the building" done tour="building">
        <div className="segmented" role="group" aria-label="Building type">
          <button aria-pressed={s.type === 'condo'} onClick={() => s.set({ type: 'condo' })}>Condo</button>
          <button aria-pressed={s.type === 'office'} onClick={() => s.set({ type: 'office' })}>Office</button>
        </div>
      </Step>

      <RulesBox />

      <details className="more">
        <summary>More options{changed ? ' (changed)' : ''}</summary>
        {s.type === 'condo' ? (
          <label className="check">
            <input type="checkbox" checked={s.bigUnits} onChange={(e) => s.set({ bigUnits: e.target.checked })} />
            Units of 60 m² or larger (need more parking)
          </label>
        ) : (
          <label className="check">
            <input type="checkbox" checked={s.station} onChange={(e) => s.set({ station: e.target.checked })} />
            Rail station within 500 m (allows a larger office)
          </label>
        )}
        <p className="hint small">Assumptions, not law:</p>
        {ASSUMPTIONS.map((a) => (
          <NumberField key={a.key} label={a.label} min={a.min} max={a.max} step={a.step} unit={a.unit} value={s.assumptions[a.key]} onChange={(v) => s.set({ assumptions: { ...s.assumptions, [a.key]: v } })} />
        ))}
        {changed && <button className="ghost" onClick={() => s.set({ assumptions: DEFAULT_ASSUMPTIONS })}>Reset assumptions</button>}
      </details>
    </Panel>
  )
}

/** Short summary of the main rules for the current plot. The button opens all rules. */
function RulesBox() {
  const s = useStore()
  const { result, roads } = useSolved()
  const solved = result?.ok ? result : null
  const widest = roads.length ? Math.max(...roads.map((r) => r.width)) : null
  const lines = [
    {
      label: 'Total floor area',
      value: solved ? `up to ${area(solved.plotArea * YOR9.far)}` : `up to ${YOR9.far} × plot area`,
    },
    { label: 'Open space', value: `at least ${Math.round(OPEN_SPACE_SHARE[s.type] * 100)}% of plot` },
    {
      label: 'Height',
      value:
        widest === null
          ? 'set by the road width'
          : widest >= LARGE.road
            ? `tall allowed (${widest} m road)`
            : `under ${LARGE.height} m (${widest} m road)`,
    },
  ]
  return (
    <section className="rules-box" data-tour="rules" aria-labelledby="rules-box-title">
      <h3 id="rules-box-title"><span aria-hidden>§</span>Rules for this plot</h3>
      <dl>
        {lines.map((l) => (
          <div key={l.label}><dt>{l.label}</dt><dd>{l.value}</dd></div>
        ))}
      </dl>
      <button className="rules-open" aria-haspopup="dialog" onClick={() => s.set({ rulesOpen: true })}>
        See all rules and sources →
      </button>
    </section>
  )
}
