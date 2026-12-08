import { useEffect, useRef, useState } from 'react'
import { useSolved } from '../app/solver'
import { covered } from '../app/layout'
import { useStore } from '../app/store'
import { makeFrame, toLocal, type Frame } from '../geometry/project'
import { centroid, pointInRing } from '../geometry/measure'
import type { LngLat, Ring } from '../rules/types'
import { loadSurroundings, type Surroundings } from '../site/surroundings'
import type { ContextData } from './buildMeshes'
import { createScene, type PlotScene } from './createScene'
import { PlotGuide } from '../ui/PlotGuide'
import { Storyboard, useStory } from '../ui/Storyboard'

const ROAD_WIDTH: Record<string, number> = { motorway: 20, trunk: 18, primary: 16, secondary: 13, tertiary: 10, minor: 6, service: 3.5, track: 3 }

const saved = {
  a: () => import('../../data/surroundings/a.json'),
  c: () => import('../../data/surroundings/c.json'),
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
    roads: data.roads.map((r) => ({ width: ROAD_WIDTH[r.kind] ?? 5, line: local(r.line) })),
  }
}

export function Scene3D() {
  const host = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<PlotScene | null>(null)
  const [ready, setReady] = useState(false)
  const [broken, setBroken] = useState(false)
  const [context, setContext] = useState<{ key: string; data: Surroundings } | null>(null)
  const [contextState, setContextState] = useState<'loading' | 'ok' | 'failed'>('loading')
  const [attempt, setAttempt] = useState(0)

  const { ring, roads, result, frame, busy, zone } = useSolved()
  const { design, showEnvelope, showSurroundings, demo, plot, set, type, view, leftOpen, rightOpen, mapCentre, drawing, startDrawing, story } = useStore()
  const scenes = useStory()
  const layers = story !== null && scenes ? scenes[Math.min(story, scenes.length - 1)].layers : null
  const [hover, setHover] = useState<{ text: string; x: number; y: number } | null>(null)
  const side = covered(view, leftOpen, rightOpen, '3d')
  /** Height that the walkthrough card covers at the bottom of the 3D view. */
  const storyHeight = story !== null ? 330 : 0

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
    if (ready) sceneRef.current?.setInset(side.left, side.right, storyHeight)
  }, [ready, side.left, side.right, storyHeight])

  useEffect(() => {
    if (!ready) return
    const empty = !plot && context?.key.startsWith('map|')
    const place = empty ? makeFrame([mapCentre]) : frame
    sceneRef.current?.setContext(context && place && (ring || empty) ? toContext(context.data, place, ring ?? []) : null)
  }, [ready, context, frame, ring, plot, mapCentre])

  useEffect(() => {
    if (ready) sceneRef.current?.setVisible(layers ? layers.envelope : showEnvelope, showSurroundings, layers ? layers.design : true)
  }, [ready, showEnvelope, showSurroundings, layers?.envelope, layers?.design])

  // Frame the camera when the plot changes place, and when the first design arrives.
  const hasDesign = Boolean(selected?.floors.length)
  useEffect(() => {
    if (ready) sceneRef.current?.resetView()
  }, [ready, key, hasDesign, design])

  const visible = { left: side.left + 12, right: side.right + 12 }
  const designFails = Boolean(solved && selected && !selected.passes && solved.designs.some((d) => d.passes))
  return (
    <div className="scene">
      <div ref={host} className="scene-canvas" aria-label="3D view of the plot, the allowed space and the design" />
      {hover && (
        <div className="hover-tip" style={{ left: hover.x + 14, top: hover.y + 14 }}>{hover.text}</div>
      )}
      {!plot && !drawing && !broken && (
        <div className="scene-empty" style={{ left: `calc(50% + ${(side.left - side.right) / 2}px)` }}>
          <div className="guide">
            <strong>No plot yet</strong>
            <p>This is the area at the centre of the map. Draw a plot inside a brown ย.9 area to see what you can build.</p>
            <button className="primary" onClick={startDrawing}>Draw a plot</button>
          </div>
        </div>
      )}
      {layers && (
        <div className="story-wrap">
          <Storyboard />
        </div>
      )}
      {plot && !layers && !broken && !selected?.floors.length && (
        <div className="scene-empty" style={{ left: `calc(50% + ${(side.left - side.right) / 2}px)` }}>
          {designFails ? (
            <div className="guide">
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
          <li title="Floors that the building can sell or rent"><i style={{ background: 'var(--floor)' }} />{type === 'condo' ? 'Condo' : 'Office'} floors</li>
          <li title="Car parking floors. They count in floor area and height."><i style={{ background: 'var(--parking)' }} />Parking</li>
          <li title="The building must stay inside this shape"><i className="outline" />Allowed space</li>
          <li title="Your plot. The green part outside the building is open space."><i style={{ background: '#9fdcae' }} />Plot / open space</li>
          <li title="The roads that you marked, at the width that you entered"><i style={{ background: '#d9a05b' }} />Your roads</li>
          <li title="Existing buildings from OpenStreetMap"><i style={{ background: '#d6d9de' }} />Existing buildings</li>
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
