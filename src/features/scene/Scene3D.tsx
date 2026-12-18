import { useEffect, useRef, useState } from 'react'
import { useSolved } from '../../state/solver'
import { covered, usePhone, useShownView } from '../../state/layout'
import { retrySurroundings, useSurroundings } from '../../state/surroundings'
import { useStore } from '../../state/store'
import { makeFrame, toLocal, type Frame } from '../../geometry/project'
import type { LngLat, Ring } from '../../rules/types'
import { findConflicts, NO_CONFLICTS, type Conflicts } from '../../site/conflicts'
import type { Surroundings } from '../../site/surroundings'
import { CLASS_WIDTH } from '../../site/roadGuess'
import type { ContextData } from './buildSurroundings'
import { createScene, type PlotScene } from './createScene'
import { PlotGuide } from '../../components/PlotGuide'

function toContext(data: Surroundings, frame: Frame, plot: Ring, conflicts: Conflicts): ContextData {
  const local = (line: LngLat[]) => line.map((p) => toLocal(frame, p))
  const solid = (b: Surroundings['buildings'][number]) => {
    const [outer, ...holes] = b.rings.map((r) => local(r.slice(0, -1)))
    return { height: b.height, poly: { outer, holes } }
  }
  const onPlot = new Set(conflicts.buildings.map((b) => b.index))
  return {
    // A building that overlaps the plot is removed for the new project, also when only a part of it is on the plot.
    buildings: data.buildings.filter((_, i) => !onPlot.has(i)).map(solid).filter((b) => b.poly.outer.length > 2),
    removed: conflicts.buildings.filter((b) => !b.duplicate).map((b) => solid(data.buildings[b.index])),
    // The same assumed widths as the road guess, so that the two agree.
    roads: data.roads.map((r) => ({ width: CLASS_WIDTH[r.kind] ?? 5, line: local(r.line) })),
    plot,
  }
}

export function Scene3D() {
  const host = useRef<HTMLDivElement>(null)
  const label = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<PlotScene | null>(null)
  const [ready, setReady] = useState(false)
  const [broken, setBroken] = useState(false)
  const { key, data: around, status: contextState, conflicts } = useSurroundings()
  const phone = usePhone()
  const [legendOpen, setLegendOpen] = useState(false)

  const { ring, roads, result, frame, busy } = useSolved()
  const { design, showEnvelope, showSurroundings, showRemoved, plot, set, type, leftOpen, rightOpen, mapCentre, drawing, startDrawing, guide } = useStore()
  const [hover, setHover] = useState<{ text: string; x: number; y: number } | null>(null)
  const view = useShownView()
  const side = covered(view, leftOpen, rightOpen, '3d', host.current?.clientHeight)

  const solved = result?.ok ? result : null
  const selected = solved?.designs.find((d) => d.id === design) ?? null
  const large = selected ? (selected.floors.length ? selected.large : design === 'tower') : false
  const envelope = solved ? (large && solved.envelopes.large ? solved.envelopes.large : solved.envelopes.low) : null

  useEffect(() => {
    let cancelled = false
    createScene(host.current!)
      .then((scene) => {
        if (cancelled) return scene.dispose()
        sceneRef.current = scene
        scene.setHover(setHover)
        scene.setLabel(label.current)
        ;(window as unknown as { __scene?: PlotScene }).__scene = scene
        setReady(true)
      })
      .catch((error) => {
        console.error(error)
        setBroken(true)
      })
    return () => {
      cancelled = true
      sceneRef.current?.dispose()
      sceneRef.current = null
      setReady(false)
    }
  }, [])

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene || !ready) return
    scene.setSite(ring, roads)
  }, [ready, ring, roads])

  useEffect(() => {
    if (!ready) return
    sceneRef.current?.setEnvelope(envelope?.floors ?? null)
    sceneRef.current?.setDesign(selected?.floors ?? null, type === 'condo' ? 'Condo floor' : 'Office floor', selected?.planted)
  }, [ready, envelope, selected, type])

  useEffect(() => {
    if (!ready) return
    const empty = !plot && key.startsWith('map|')
    const place = empty ? makeFrame([mapCentre]) : frame
    // The rebuild takes more than one frame. Wait until a corner drag stops.
    const wait = setTimeout(() => {
      // During a new load the old buildings stay, so check them again for this plot.
      const onPlot = plot && around ? (conflicts ?? findConflicts(plot, roads, around)) : NO_CONFLICTS
      sceneRef.current?.setContext(around && place && (ring || empty) ? toContext(around, place, ring ?? [], onPlot) : null)
    }, 120)
    return () => clearTimeout(wait)
  }, [ready, around, conflicts, key, frame, ring, roads, plot, mapCentre])

  useEffect(() => {
    if (ready) sceneRef.current?.setVisible(showEnvelope, showSurroundings, showRemoved)
  }, [ready, showEnvelope, showSurroundings, showRemoved])

  // Frame the camera when the plot changes place, and when the first design arrives.
  const hasDesign = Boolean(selected?.floors.length)
  useEffect(() => {
    if (ready) sceneRef.current?.resetView()
  }, [ready, key, hasDesign, design])

  const visible = { left: side.left + 12, right: side.right + 12 }
  const designFails = Boolean(solved && selected && !selected.passes && solved.designs.some((d) => d.passes))
  return (
    <div className="scene" data-tour="scene">
      <div ref={host} className="scene-canvas" aria-label="3D view of the plot, the allowed space and the design" />
      {/* One element for the life of the scene: the scene moves it over the roof of the design. */}
      <div ref={label} className="design-label" aria-hidden>
        {selected?.floors.length ? (
          <div className="design-label-pill">
            <strong>✦ Your building</strong>
            <span>{selected.floors.length} floors · {Math.round(selected.floors[selected.floors.length - 1].top)} m</span>
          </div>
        ) : null}
      </div>
      {hover && (
        <div className="hover-tip" style={{ left: hover.x + 14, top: hover.y + 14 }}>{hover.text}</div>
      )}
      {!plot && !drawing && !broken && guide === null && (
        <div className="scene-empty" style={{ left: `calc(50% + ${(side.left - side.right) / 2}px)` }}>
          <div className="guide">
            <strong>No plot yet</strong>
            <p>This is the area at the centre of the map. Draw a plot inside a brown ย.9 area to see what you can build.</p>
            <button className="primary" onClick={startDrawing}>Draw a plot</button>
          </div>
        </div>
      )}
      {/* In Map + 3D the map shows the same card, so the 3D view shows it only when the design does not fit. */}
      {plot && guide === null && !broken && !selected?.floors.length && (view !== 'split' || designFails) && (
        <div className="scene-empty scene-low" style={{ left: `calc(50% + ${(side.left - side.right) / 2}px)` }}>
          {designFails ? (
            <div className="guide guide-pop">
              <strong>This design does not fit</strong>
              <p>{selected?.reason}</p>
              <button className="primary" onClick={() => set({ design: solved!.designs.find((d) => d.passes)!.id })}>Show a design that fits</button>
            </div>
          ) : (
            <PlotGuide />
          )}
        </div>
      )}
      {broken && <div className="overlay-note">This browser cannot show 3D. The numbers and checklists are still correct.</div>}

      <div className="scene-status" role="status" style={{ left: visible.left }}>
        {busy && <span>Updating…</span>}
        {contextState === 'loading' && <span>Loading surroundings…</span>}
        {contextState === 'failed' && (
          <span>Surroundings are not available. <button onClick={retrySurroundings}>Retry</button></span>
        )}
      </div>

      <div className="scene-bar" style={{ left: visible.left, right: visible.right, bottom: side.bottom + 10 }}>
        {(!phone || legendOpen) && <ul className="legend" aria-label="Colours">
          <li title="Floors that the building can sell or rent"><i style={{ background: type === 'condo' ? 'var(--floor)' : 'var(--office)' }} />{type === 'condo' ? 'Condo' : 'Office'} floors</li>
          <li title="Car parking floors. They count in floor area and height."><i style={{ background: 'var(--parking)' }} />Parking</li>
          <li title="The building must stay inside this shape"><i className="outline" />Allowed space</li>
          <li title="Your plot. The green part outside the building is open space."><i style={{ background: '#9fdcae' }} />Plot / open space</li>
          <li title="Estimate: the open space without the car way and the fire road"><i style={{ background: '#4fa866' }} />Ground for planting</li>
          {Boolean(conflicts?.count) && <li title="Existing buildings on the plot. The design assumes that they are removed."><i className="outline removed" />Removed buildings</li>}
          <li title="The roads that you marked, at the width that you entered"><i style={{ background: '#d9a05b' }} />Your roads</li>
          <li title="Outlines and roads from OpenStreetMap. Heights are mostly placeholders, not measured. Colours, windows, roofs and trees are illustrative."><i style={{ background: '#e0c9a0' }} />Surroundings (illustrative)</li>
        </ul>}
        <div className="scene-tools">
          {phone && <button aria-pressed={legendOpen} onClick={() => setLegendOpen(!legendOpen)}>Colours</button>}
          <button onClick={() => sceneRef.current?.resetView()} title="Show the whole building again">Reset view</button>
          <button aria-pressed={showEnvelope} onClick={() => set({ showEnvelope: !showEnvelope })}>Allowed space</button>
          <button aria-pressed={showSurroundings} onClick={() => set({ showSurroundings: !showSurroundings })}>Surroundings</button>
          {Boolean(conflicts?.count) && <button aria-pressed={showRemoved} onClick={() => set({ showRemoved: !showRemoved })} title="Show the outlines of the existing buildings on the plot">Removed buildings</button>}
        </div>
      </div>
    </div>
  )
}
