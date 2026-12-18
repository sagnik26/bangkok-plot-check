/**
 * Existing buildings and roads around the plot, for the map, the 3D view and the result.
 * One load for all three, so that they always agree.
 */
import { create } from 'zustand'
import { findConflicts, type Conflicts } from '../site/conflicts'
import type { Surroundings } from '../site/surroundings'
import type { LngLat } from '../rules/types'
import { useStore } from './store'

type State = {
  /** The place that the data belongs to. It starts with "map|" when there is no plot. */
  key: string
  data: Surroundings | null
  status: 'loading' | 'ok' | 'failed'
  /** What is on the plot. null = not checked. */
  conflicts: Conflicts | null
  /** The same for the outline that the user draws now, with the data that it belongs to. */
  drawing: { data: Surroundings; conflicts: Conflicts } | null
}

export const useSurroundings = create<State>(() => ({ key: '', data: null, status: 'loading', conflicts: null, drawing: null }))

const saved = {
  a: () => import('../../constants/data/surroundings/a.json'),
  c: () => import('../../constants/data/surroundings/c.json'),
}

const centreOf = (points: LngLat[]): LngLat => [
  points.reduce((s, p) => s + p[0], 0) / points.length,
  points.reduce((s, p) => s + p[1], 0) / points.length,
]

/** A new key about each 100 m, and for a plot that grows past the loaded area. */
function placeOf(s: ReturnType<typeof useStore.getState>) {
  if (!s.plot) return { key: `map|${s.mapCentre[0].toFixed(3)},${s.mapCentre[1].toFixed(3)}`, points: [s.mapCentre] }
  const c = centreOf(s.plot)
  const size = Math.max(...s.plot.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1])))
  return { key: `${s.demo ?? ''}|${c[0].toFixed(3)},${c[1].toFixed(3)}|${Math.ceil(size * 500)}`, points: s.plot }
}

// Loaded on demand: the tile reader is not needed for the first screen.
async function loadAround(points: LngLat[]): Promise<Surroundings> {
  const { loadSurroundings, radiusFor } = await import('../site/surroundings')
  const centre = centreOf(points)
  return loadSurroundings(centre, radiusFor(points, centre))
}

function checkPlot() {
  const { plot, roads } = useStore.getState()
  const { data, status, key } = useSurroundings.getState()
  const ready = plot && data && status === 'ok' && !key.startsWith('map|')
  useSurroundings.setState({ conflicts: ready ? findConflicts(plot, roads, data) : null })
}

let request = 0
async function load() {
  const s = useStore.getState()
  const { key, points } = placeOf(s)
  const id = ++request
  useSurroundings.setState({ key, status: 'loading', conflicts: null })
  try {
    const data = s.plot && s.demo ? ((await saved[s.demo]()).default as unknown as Surroundings) : await loadAround(points)
    if (id !== request) return
    useSurroundings.setState({ data, status: 'ok' })
    checkPlot()
  } catch {
    if (id === request) useSurroundings.setState({ data: null, status: 'failed', conflicts: null })
  }
}
export const retrySurroundings = () => void load()

let drawRequest = 0
async function checkDrawing() {
  const points = useStore.getState().drawing
  const id = ++drawRequest
  if (!points || points.length < 3) return void (useSurroundings.getState().drawing && useSurroundings.setState({ drawing: null }))
  try {
    const data = await loadAround(points) // the tiles are kept, so a second load is quick
    if (id === drawRequest) useSurroundings.setState({ drawing: { data, conflicts: findConflicts(points, [], data) } })
  } catch {
    if (id === drawRequest) useSurroundings.setState({ drawing: null })
  }
}

export function startSurroundings() {
  void load()
  return useStore.subscribe((s, prev) => {
    if (s.drawing !== prev.drawing) void checkDrawing()
    if (s.plot === prev.plot && s.mapCentre === prev.mapCentre && s.demo === prev.demo && s.roads === prev.roads) return
    if (placeOf(s).key !== useSurroundings.getState().key) void load()
    else if (s.plot !== prev.plot || s.roads !== prev.roads) checkPlot()
  })
}
