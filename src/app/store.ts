/** Inputs and view settings only. Everything else is calculated from them. */
import { create } from 'zustand'
import { DEFAULT_ASSUMPTIONS } from '../rules/yor9'
import type { Assumptions, BuildingType, DesignId, LngLat, RoadEdge } from '../rules/types'
import { DEMOS, type DemoId } from './demos'

export type View = 'split' | 'map' | '3d'

type State = {
  plot: LngLat[] | null
  roads: RoadEdge[]
  type: BuildingType
  bigUnits: boolean
  station: boolean
  assumptions: Assumptions
  demo: DemoId | null
  drawing: LngLat[] | null
  design: DesignId
  view: View
  showEnvelope: boolean
  showSurroundings: boolean
  leftOpen: boolean
  rightOpen: boolean
  /** Ask the map to move. n changes for each request. */
  focus: { n: number; points: LngLat[] }

  loadDemo: (id: DemoId) => void
  startDrawing: () => void
  addPoint: (p: LngLat) => void
  undoPoint: () => void
  finishDrawing: () => void
  cancelDrawing: () => void
  clear: () => void
  moveCorner: (i: number, p: LngLat) => void
  insertCorner: (edge: number, p: LngLat) => void
  removeCorner: (i: number) => void
  toggleRoad: (edge: number) => void
  setRoadWidth: (edge: number, width: number) => void
  set: (patch: Partial<Pick<State, 'type' | 'bigUnits' | 'station' | 'assumptions' | 'design' | 'view' | 'showEnvelope' | 'showSurroundings' | 'leftOpen' | 'rightOpen'>>) => void
  moveTo: (points: LngLat[]) => void
}

const DEFAULT_ROAD = 8
const first = DEMOS[0]

export const useStore = create<State>((set, get) => ({
  plot: first.ring,
  roads: first.roads,
  type: 'condo',
  bigUnits: false,
  station: false,
  assumptions: DEFAULT_ASSUMPTIONS,
  demo: 'a',
  drawing: null,
  design: 'max',
  view: 'split',
  showEnvelope: true,
  showSurroundings: true,
  leftOpen: true,
  rightOpen: true,
  focus: { n: 1, points: first.ring },

  loadDemo: (id) => {
    const d = DEMOS.find((x) => x.id === id)!
    set({ plot: d.ring, roads: d.roads, demo: id, drawing: null, design: 'max', focus: { n: get().focus.n + 1, points: d.ring } })
  },
  // Drawing needs the map. Split keeps the 3D view visible too.
  startDrawing: () => set((s) => ({ drawing: [], view: s.view === '3d' ? 'split' : s.view })),
  addPoint: (p) => set((s) => (s.drawing ? { drawing: [...s.drawing, p] } : {})),
  undoPoint: () => set((s) => (s.drawing ? { drawing: s.drawing.slice(0, -1) } : {})),
  finishDrawing: () =>
    set((s) =>
      s.drawing && s.drawing.length >= 3
        ? { plot: s.drawing, roads: [], demo: null, drawing: null, design: 'max', view: s.view === 'map' ? 'split' : s.view, focus: { n: s.focus.n + 1, points: s.drawing } }
        : {},
    ),
  cancelDrawing: () => set({ drawing: null }),
  clear: () => set({ plot: null, roads: [], demo: null, drawing: null }),
  moveCorner: (i, p) => set((s) => (s.plot ? { plot: s.plot.map((q, k) => (k === i ? p : q)), demo: null } : {})),
  insertCorner: (edge, p) =>
    set((s) => {
      if (!s.plot) return {}
      const plot = [...s.plot.slice(0, edge + 1), p, ...s.plot.slice(edge + 1)]
      // Both halves of a split road edge stay road edges.
      const roads = s.roads.flatMap((r) =>
        r.edge < edge ? [r] : r.edge === edge ? [r, { ...r, edge: edge + 1 }] : [{ ...r, edge: r.edge + 1 }],
      )
      return { plot, roads, demo: null }
    }),
  removeCorner: (i) =>
    set((s) => {
      if (!s.plot || s.plot.length <= 3) return {}
      const n = s.plot.length
      const before = (i - 1 + n) % n
      const merged = s.roads.find((r) => r.edge === before) ?? s.roads.find((r) => r.edge === i)
      const renumber = (e: number) => (e > i ? e - 1 : e)
      const roads = s.roads.filter((r) => r.edge !== i && r.edge !== before).map((r) => ({ ...r, edge: renumber(r.edge) }))
      if (merged) roads.push({ width: merged.width, edge: i === 0 ? n - 2 : before })
      return { plot: s.plot.filter((_, k) => k !== i), roads: roads.sort((a, b) => a.edge - b.edge), demo: null }
    }),
  toggleRoad: (edge) =>
    set((s) => ({
      roads: s.roads.some((r) => r.edge === edge)
        ? s.roads.filter((r) => r.edge !== edge)
        : [...s.roads, { edge, width: s.roads.at(-1)?.width ?? DEFAULT_ROAD }].sort((a, b) => a.edge - b.edge),
    })),
  setRoadWidth: (edge, width) => set((s) => ({ roads: s.roads.map((r) => (r.edge === edge ? { ...r, width } : r)) })),
  set: (patch) => set(patch),
  moveTo: (points) => set((s) => ({ focus: { n: s.focus.n + 1, points } })),
}))
