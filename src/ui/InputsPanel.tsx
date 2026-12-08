import { useSolved } from '../app/solver'
import { useStore } from '../app/store'
import { outlineProblem, ringArea } from '../geometry/measure'
import { DEFAULT_ASSUMPTIONS } from '../rules/yor9'
import type { Assumptions } from '../rules/types'
import { NumberField } from './NumberField'
import { area } from './format'

const ASSUMPTIONS: { key: keyof Assumptions; label: string; min: number; max: number; step: number; unit: string }[] = [
  { key: 'condoFloor', label: 'Condo floor height', min: 2.6, max: 6, step: 0.1, unit: 'm' },
  { key: 'officeFloor', label: 'Office floor height', min: 3, max: 6, step: 0.1, unit: 'm' },
  { key: 'parkingFloor', label: 'Parking floor height', min: 2.4, max: 5, step: 0.1, unit: 'm' },
  { key: 'parkingSpaceArea', label: 'Area for each space', min: 20, max: 50, step: 1, unit: 'm²' },
  { key: 'minWidth', label: 'Narrowest buildable part', min: 4, max: 20, step: 0.5, unit: 'm' },
]

export function InputsPanel() {
  const s = useStore()
  const { ring, zone } = useSolved()
  const changed = ASSUMPTIONS.some((a) => s.assumptions[a.key] !== DEFAULT_ASSUMPTIONS[a.key])

  return (
    <aside className="inputs" aria-label="Inputs">
      <section>
        <h2><b>1</b> Plot</h2>
        <div className="row">
          {s.drawing ? (
            <>
              <button className="primary" disabled={s.drawing.length < 3} onClick={s.finishDrawing}>Finish</button>
              <button onClick={s.cancelDrawing}>Cancel</button>
            </>
          ) : (
            <>
              <button className="primary" onClick={s.startDrawing}>Draw a plot</button>
              <button disabled={!s.plot} onClick={s.clear}>Clear</button>
            </>
          )}
        </div>
        {s.plot && ring ? (
          <dl className="facts">
            <div><dt>Area</dt><dd>{outlineProblem(ring) ? '—' : area(ringArea(ring))}</dd></div>
            <div><dt>Zone</dt><dd>{zone ? (zone.status === 'outside' ? 'not ย.9' : zone.name) : '—'}</dd></div>
            <div><dt>Corners</dt><dd>{s.plot.length}</dd></div>
          </dl>
        ) : (
          <p className="hint">Draw a plot in a brown ย.9 area, or open a demo plot.</p>
        )}
        {s.plot && !s.drawing && <p className="hint">Drag a corner to move it. Drag a small dot to add one. Right-click a corner to remove it.</p>}
      </section>

      <section>
        <h2><b>2</b> Roads</h2>
        <p className="hint">Click each edge on the map that faces a public road.</p>
        {s.plot && (
          <div className="edge-buttons" role="group" aria-label="Road edges">
            {s.plot.map((_, i) => (
              <button key={i} aria-pressed={s.roads.some((r) => r.edge === i)} onClick={() => s.toggleRoad(i)} aria-label={`Edge ${i + 1} faces a road`}>
                {i + 1}
              </button>
            ))}
          </div>
        )}
        {s.roads.map((r, i) => (
          <div className="road" key={r.edge}>
            <NumberField label={`Road ${i + 1} width, edge ${r.edge + 1}`} value={r.width} min={3} max={100} step={0.5} unit="m" onChange={(v) => s.setRoadWidth(r.edge, v)} />
            <button onClick={() => s.toggleRoad(r.edge)} aria-label={`Remove road ${i + 1}`}>✕</button>
          </div>
        ))}
        {s.demo && <p className="hint">Demo road widths are assumptions. Edges come from OpenStreetMap.</p>}
      </section>

      <section>
        <h2><b>3</b> Building type</h2>
        <div className="segmented" role="group" aria-label="Building type">
          <button aria-pressed={s.type === 'condo'} onClick={() => s.set({ type: 'condo' })}>Condominium</button>
          <button aria-pressed={s.type === 'office'} onClick={() => s.set({ type: 'office' })}>Office</button>
        </div>
      </section>

      <section>
        <h2><b>4</b> Options</h2>
        {s.type === 'condo' ? (
          <label className="check">
            <input type="checkbox" checked={s.bigUnits} onChange={(e) => s.set({ bigUnits: e.target.checked })} />
            Units are 60 m² or larger (more parking)
          </label>
        ) : (
          <label className="check">
            <input type="checkbox" checked={s.station} onChange={(e) => s.set({ station: e.target.checked })} />
            A rail station is within 500 m
          </label>
        )}
        <details>
          <summary>Assumptions{changed ? ' (changed)' : ''}</summary>
          {ASSUMPTIONS.map((a) => (
            <NumberField key={a.key} label={a.label} min={a.min} max={a.max} step={a.step} unit={a.unit} value={s.assumptions[a.key]} onChange={(v) => s.set({ assumptions: { ...s.assumptions, [a.key]: v } })} />
          ))}
          {changed && <button onClick={() => s.set({ assumptions: DEFAULT_ASSUMPTIONS })}>Reset</button>}
        </details>
      </section>
    </aside>
  )
}
