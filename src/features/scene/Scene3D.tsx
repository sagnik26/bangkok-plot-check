import { useEffect, useRef, useState } from 'react'
import { useSolved } from '../../state/solver'
import { covered } from '../../state/layout'
import { useStore } from '../../state/store'
import { makeFrame, toLocal, type Frame } from '../../geometry/project'
import { centroid, pointInRing } from '../../geometry/measure'
import type { LngLat, Ring } from '../../rules/types'
import { loadSurroundings, type Surroundings } from '../../site/surroundings'
import { CLASS_WIDTH } from '../../site/roadGuess'
import type { ContextData } from './buildSurroundings'
import { createScene, type Picked, type PlotScene } from './createScene'
import { PlotGuide } from '../../components/PlotGuide'

const DESIGN_NAMES: Record<string, string> = { max: 'Biggest', open: 'More garden', tower: 'Tower' }

const saved = {
  a: () => import('../../../constants/data/surroundings/a.json'),
  c: () => import('../../../constants/data/surroundings/c.json'),
}

function toContext(data: Surroundings, frame: Frame, plot: Ring): ContextData {
  const local = (line: LngLat[]) => line.map((p) => toLocal(frame, p))
  return {
    buildings: data.buildings
      .map((b) => {
        const [outer, ...holes] = b.rings.map((r) => local(r.slice(0, -1)))
        return { height: b.height, poly: { outer, holes } }
      })
      // Existing buildings on the plot are removed for the new project.
      .filter((b) => b.poly.outer.length > 2 && !pointInRing(centroid(b.poly.outer), plot)),
    // The same assumed widths as the road guess, so that the two agree.
    roads: data.roads.map((r) => ({ width: CLASS_WIDTH[r.kind] ?? 5, line: local(r.line) })),
    plot,
  }
}

export function Scene3D() {
  const host = useRef<HTMLDivElement>(null)
  const label = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const [picked, setPicked] = useState<Picked>(null)
  // The scene keeps one callback. This ref always holds the newest one.
  const onPick = useRef<(p: Picked) => void>(() => {})
  const sceneRef = useRef<PlotScene | null>(null)
  const [ready, setReady] = useState(false)
  const [broken, setBroken] = useState(false)
  const [context, setContext] = useState<{ key: string; data: Surroundings } | null>(null)
  const [contextState, setContextState] = useState<'loading' | 'ok' | 'failed'>('loading')
  const [attempt, setAttempt] = useState(0)

  const { ring, roads, result, frame, busy } = useSolved()
  const { design, showEnvelope, showSurroundings, demo, plot, set, type, view, leftOpen, rightOpen, mapCentre, drawing, startDrawing, guide } = useStore()
  const [hover, setHover] = useState<{ text: string; x: number; y: number } | null>(null)
  const side = covered(view, leftOpen, rightOpen, '3d')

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
        scene.setCard(card.current)
        scene.setPick((p) => onPick.current(p))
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

  // Load surroundings again only when the plot moves to another place (about 100 m).
  // With no plot, show the place at the centre of the map.
  const key = plot ? `${demo ?? ''}|${plot[0][0].toFixed(3)},${plot[0][1].toFixed(3)}` : `map|${mapCentre[0].toFixed(3)},${mapCentre[1].toFixed(3)}`
  useEffect(() => {
    let cancelled = false
    setContextState('loading')
    const centre: LngLat = plot
      ? [plot.reduce((s, p) => s + p[0], 0) / plot.length, plot.reduce((s, p) => s + p[1], 0) / plot.length]
      : mapCentre
    const load = plot && demo ? saved[demo]().then((m) => m.default as unknown as Surroundings) : loadSurroundings(centre)
    load
      .then((data) => {
        if (cancelled) return
        setContext({ key, data })
        setContextState('ok')
      })
      .catch(() => {
        if (cancelled) return
        setContext(null)
        setContextState('failed')
      })
    return () => {
      cancelled = true
    }
    // key holds the place: plot, demo and map centre change it only after a move of about 100 m.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt])

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene || !ready) return
    scene.setSite(ring, roads)
  }, [ready, ring, roads])

  useEffect(() => {
    if (!ready) return
    sceneRef.current?.setEnvelope(envelope?.floors ?? null)
    sceneRef.current?.setDesign(selected?.floors ?? null, type === 'condo' ? 'Condo floor' : 'Office floor')
  }, [ready, envelope, selected, type])

  useEffect(() => {
    if (!ready) return
    const empty = !plot && context?.key.startsWith('map|')
    const place = empty ? makeFrame([mapCentre]) : frame
    // The rebuild takes more than one frame. Wait until a corner drag stops.
    const wait = setTimeout(() => {
      sceneRef.current?.setContext(context && place && (ring || empty) ? toContext(context.data, place, ring ?? []) : null)
    }, 120)
    return () => clearTimeout(wait)
  }, [ready, context, frame, ring, plot, mapCentre])

  useEffect(() => {
    if (ready) sceneRef.current?.setVisible(showEnvelope, showSurroundings)
  }, [ready, showEnvelope, showSurroundings])

  // Frame the camera when the plot changes place, and when the first design arrives.
  const hasDesign = Boolean(selected?.floors.length)
  useEffect(() => {
    if (ready) sceneRef.current?.resetView()
  }, [ready, key, hasDesign, design])

  // A click on the design opens the result panel and its edit card. A second click closes both.
  onPick.current = (p) => {
    if (p?.kind === 'design') {
      const again = picked?.kind === 'design'
      setPicked(again ? null : p)
      set({ rightOpen: !again })
    } else setPicked(p)
  }
  const unpick = () => {
    sceneRef.current?.clearPick()
    setPicked(null)
  }
  // Esc closes a card. A new place closes it too: its buildings are gone.
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && unpick()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  useEffect(() => setPicked(null), [key])
  const designPicked = picked?.kind === 'design' && Boolean(selected?.floors.length)
  const building = picked?.kind === 'building' ? picked.info : null

  const visible = { left: side.left + 12, right: side.right + 12 }
  const designFails = Boolean(solved && selected && !selected.passes && solved.designs.some((d) => d.passes))
  return (
    <div className="scene" data-tour="scene">
      <div ref={host} className="scene-canvas" aria-label="3D view of the plot, the allowed space and the design" />
      {/* One element for the life of the scene: the scene moves it over the roof of the design. */}
      <div ref={label} className="design-label" aria-hidden>
        {selected?.floors.length ? (
          <div className={`design-label-pill${designPicked ? ' picked' : ''}`}>
            <strong>✦ Your building</strong>
            <span>{selected.floors.length} floors · {Math.round(selected.floors[selected.floors.length - 1].top)} m</span>
          </div>
        ) : null}
        {/* Edit card: change the design and the use here. The panel at the right has the details. */}
        {designPicked && solved && (
          <div className="pick-card edit-card" role="dialog" aria-label="Edit your building">
            <div className="pick-card-head">
              <strong>Edit your building</strong>
              <button className="ghost" onClick={unpick} aria-label="Close">✕</button>
            </div>
            <p className="pick-card-label">Design</p>
            <div className="design-chips" role="group" aria-label="Design">
              {solved.designs.map((d) => (
                <button key={d.id} aria-pressed={design === d.id} className={d.passes ? '' : 'off'} onClick={() => set({ design: d.id })}
                  title={d.passes ? d.name : `${d.name}: does not fit. ${d.reason ?? ''}`}>
                  {DESIGN_NAMES[d.id]} <span aria-hidden>{d.passes ? '✓' : '✕'}</span>
                </button>
              ))}
            </div>
            <p className="pick-card-label">Use</p>
            <div className="segmented" role="group" aria-label="Building type">
              <button aria-pressed={type === 'condo'} onClick={() => set({ type: 'condo' })}>Condo</button>
              <button aria-pressed={type === 'office'} onClick={() => set({ type: 'office' })}>Office</button>
            </div>
            {selected && selected.passes && <p className="pick-card-note">{selected.gfa.toLocaleString('en-US', { maximumFractionDigits: 0 })} m² · {selected.floors.length} floors · {Math.round(selected.height)} m</p>}
          </div>
        )}
      </div>
      {/* Card of a picked existing building. The scene moves it over its roof. */}
      <div ref={card} className="design-label building-card-anchor">
        {building && (
          <div className="pick-card building-card" role="dialog" aria-label="Existing building">
            <div className="pick-card-head">
              <strong>Existing building</strong>
              <button className="ghost" onClick={unpick} aria-label="Close">✕</button>
            </div>
            <dl>
              <div><dt>Height</dt><dd>{building.guessed ? `about ${Math.round(building.height)} m` : `${Math.round(building.height * 10) / 10} m`}</dd></div>
              <div><dt>Storeys</dt><dd>about {Math.max(1, Math.round(building.height / 3))}</dd></div>
              <div><dt>Footprint</dt><dd>{Math.round(building.area).toLocaleString('en-US')} m²</dd></div>
            </dl>
            <p className="pick-card-note">
              {building.guessed
                ? 'The map has no height for this building. The height is invented from its size, for illustration.'
                : 'Outline and height from OpenStreetMap.'}
            </p>
          </div>
        )}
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
          <span>Surroundings are not available. <button onClick={() => setAttempt(attempt + 1)}>Retry</button></span>
        )}
      </div>

      <div className="scene-bar" style={{ left: visible.left, right: visible.right }}>
        <ul className="legend" aria-label="Colours">
          <li title="Floors that the building can sell or rent"><i style={{ background: type === 'condo' ? 'var(--floor)' : 'var(--office)' }} />{type === 'condo' ? 'Condo' : 'Office'} floors</li>
          <li title="Car parking floors. They count in floor area and height."><i style={{ background: 'var(--parking)' }} />Parking</li>
          <li title="The building must stay inside this shape"><i className="outline" />Allowed space</li>
          <li title="Your plot. The green part outside the building is open space."><i style={{ background: '#9fdcae' }} />Plot / open space</li>
          <li title="The roads that you marked, at the width that you entered"><i style={{ background: '#d9a05b' }} />Your roads</li>
          <li title="Outlines and roads from OpenStreetMap. Heights are mostly placeholders, not measured. Colours, windows, roofs and trees are illustrative."><i style={{ background: '#e0c9a0' }} />Surroundings (illustrative)</li>
        </ul>
        <div className="scene-tools">
          <button onClick={() => sceneRef.current?.resetView()} title="Show the whole building again">Reset view</button>
          <button aria-pressed={showEnvelope} onClick={() => set({ showEnvelope: !showEnvelope })}>Allowed space</button>
          <button aria-pressed={showSurroundings} onClick={() => set({ showSurroundings: !showSurroundings })}>Surroundings</button>
        </div>
      </div>
    </div>
  )
}
