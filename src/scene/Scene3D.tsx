import { useEffect, useRef, useState } from 'react'
import { useSolved } from '../app/solver'
import { useStore } from '../app/store'
import { toLocal, type Frame } from '../geometry/project'
import { centroid, pointInRing } from '../geometry/measure'
import type { LngLat, Ring } from '../rules/types'
import { loadSurroundings, type Surroundings } from '../site/surroundings'
import type { ContextData } from './buildMeshes'
import { createScene, type PlotScene } from './createScene'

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
  const { design, showEnvelope, showSurroundings, demo, plot, set } = useStore()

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
  const key = plot ? `${demo ?? ''}|${plot[0][0].toFixed(3)},${plot[0][1].toFixed(3)}` : ''
  useEffect(() => {
    if (!plot) return setContext(null)
    let cancelled = false
    setContextState('loading')
    const centre: LngLat = [plot.reduce((s, p) => s + p[0], 0) / plot.length, plot.reduce((s, p) => s + p[1], 0) / plot.length]
    const load = demo ? saved[demo]().then((m) => m.default as unknown as Surroundings) : loadSurroundings(centre)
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
    sceneRef.current?.setDesign(selected?.floors ?? null)
  }, [ready, envelope, selected])

  useEffect(() => {
    if (!ready) return
    sceneRef.current?.setContext(context && frame && ring ? toContext(context.data, frame, ring) : null)
  }, [ready, context, frame, ring])

  useEffect(() => {
    if (ready) sceneRef.current?.setVisible(showEnvelope, showSurroundings)
  }, [ready, showEnvelope, showSurroundings])

  // Frame the camera when the plot changes place, and when the first design arrives.
  const hasDesign = Boolean(selected?.floors.length)
  useEffect(() => {
    if (ready) sceneRef.current?.resetView()
  }, [ready, key, hasDesign, design])

  return (
    <div className="scene">
      <div ref={host} className="scene-canvas" aria-label="3D view of the plot, the allowed space and the design" />
      {!broken && plot && !selected?.floors.length && (
        <div className="scene-empty">
          {!roads.length
            ? 'Click a plot edge that faces a road. The building then shows here.'
            : zone && zone.status !== 'inside'
              ? 'The plot must be fully inside a brown ย.9 area.'
              : result && !result.ok
                ? result.reason
                : selected && !selected.passes
                  ? 'This design is not possible. Select another design card.'
                  : 'Calculating…'}
        </div>
      )}
      {broken && <div className="overlay-note">This browser cannot show 3D. The numbers and checklists are still correct.</div>}
      <div className="scene-tools">
        <button onClick={() => sceneRef.current?.resetView()}>Reset view</button>
        <button aria-pressed={showEnvelope} onClick={() => set({ showEnvelope: !showEnvelope })}>Allowed space</button>
        <button aria-pressed={showSurroundings} onClick={() => set({ showSurroundings: !showSurroundings })}>Surroundings</button>
      </div>
      <ul className="legend">
        <li><i style={{ background: 'var(--floor)' }} />{useStore.getState().type === 'condo' ? 'Condo' : 'Office'} floors</li>
        <li><i style={{ background: 'var(--parking)' }} />Parking floors</li>
        <li><i className="outline" />Allowed space{solved ? (large ? ' (tall building)' : ' (below 23 m)') : ''}</li>
        <li><i style={{ background: '#d9a05b' }} />Your road widths</li>
      </ul>
      <div className="scene-status" role="status">
        {busy && <span>Updating…</span>}
        {plot && contextState === 'loading' && <span>Loading surroundings…</span>}
        {plot && contextState === 'failed' && (
          <span>Surroundings are not available. <button onClick={() => setAttempt(attempt + 1)}>Retry</button></span>
        )}
      </div>
    </div>
  )
}
