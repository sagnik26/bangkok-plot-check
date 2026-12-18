/** Inputs and view settings only. Everything else is calculated from them. */
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { DEFAULT_ASSUMPTIONS } from '../rules/yor9'
import { mixProblem } from '../rules/units'
import type { Assumptions, BuildingType, DesignId, LngLat, RoadEdge, UnitType } from '../rules/types'
import type { OwnRates } from '../designs/value'
import { DEMOS, type DemoId } from '../site/demos'
import { guessRoads } from '../site/roadGuess'
import { checkCorner, SUGGESTED, SUGGESTED_ROADS } from './tour/area'
import { STEPS } from './tour/steps'

export type View = 'split' | 'map' | '3d'

type State = {
  plot: LngLat[] | null
  roads: RoadEdge[]
  type: BuildingType
  bigUnits: boolean
  station: boolean
  assumptions: Assumptions
  /** The user's own maximum number of floors. null = the law only. */
  maxFloors: number | null
  /** Condo homes by size. Only a mix that can be used is stored. null = no mix. */
  mix: UnitType[] | null
  /** The user's own cost rates. null = the rates of the price list. */
  rates: OwnRates | null
  demo: DemoId | null
  drawing: LngLat[] | null
  design: DesignId
  view: View
  /** Map + 3D on a wide screen: map above the 3D view. Narrow screens always stack. */
  stacked: boolean
  showEnvelope: boolean
  showSurroundings: boolean
  /** Outlines of the existing buildings that the design replaces. */
  showRemoved: boolean
  leftOpen: boolean
  rightOpen: boolean
  /** Ask the map to move. n changes for each request. */
  focus: { n: number; points: LngLat[] }
  /** Map centre, rounded to about 100 m. The 3D view shows this place when there is no plot. */
  mapCentre: LngLat
  /** The rules modal is open. */
  rulesOpen: boolean
  /** Step of the guide, or null when it is closed. */
  guide: number | null
  /** Close the guide and remember it, so that it does not open by itself again. */
  endGuide: () => void
  /** Why the guide moved the last corner, if it did. */
  drawWarning: string | null
  /** Use the plot that the guide suggests. */
  applySuggested: () => void
  /** Search of the map data for roads next to a new plot. */
  roadSearch: 'idle' | 'searching' | 'found' | 'none' | 'failed'
  findRoads: () => Promise<void>
  /** Replace the plot with a fixed outline. Undo restores the plot and roads from before. */
  fixPlot: (plot: LngLat[], why: string) => void
  /** Use an outline from the plot search. Undo restores the plot from before, if there was one. */
  takePlot: (plot: LngLat[], why: string) => void
  /** Mark an edge as a road that the tool assumed. Undo removes it. */
  fixRoad: (edge: number, why: string) => void
  /** The last automatic fix, until the user undoes it or changes the plot. */
  lastFix: { why: string; plot: LngLat[]; roads: RoadEdge[] } | null
  undoFix: () => void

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
  set: (patch: Partial<Pick<State, 'type' | 'bigUnits' | 'station' | 'assumptions' | 'maxFloors' | 'mix' | 'rates' | 'design' | 'view' | 'stacked' | 'showEnvelope' | 'showSurroundings' | 'showRemoved' | 'leftOpen' | 'rightOpen' | 'mapCentre' | 'rulesOpen' | 'guide'>>) => void
  moveTo: (points: LngLat[]) => void
}

const DEFAULT_ROAD = 8
const first = DEMOS[0]

/** Inputs that stay after a reload. View settings and results do not. */
/** The Map + 3D layout is a screen setting, so it is saved apart from the plot. */
export const LAYOUT_KEY = 'bpc-layout'

const SAVED = ['plot', 'roads', 'type', 'bigUnits', 'station', 'assumptions', 'maxFloors', 'mix', 'rates', 'demo'] as const
type Saved = Pick<State, (typeof SAVED)[number]>

const isPoint = (p: unknown) => Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v))

/** Highest value of the "Maximum floors" field. */
export const MAX_OWN_FLOORS = 100
const rate = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null)

/** Use saved data only if it has the expected shape. Otherwise start on the example. */
export function readSaved(raw: unknown): Partial<Saved> {
  if (!raw || typeof raw !== 'object') return {}
  const s = raw as Partial<Saved>
  const plotOk = s.plot === null || (Array.isArray(s.plot) && s.plot.length >= 3 && s.plot.every(isPoint))
  const roadsOk = Array.isArray(s.roads) && s.roads.every((r) => Number.isInteger(r?.edge) && Number.isFinite(r?.width))
  if (!plotOk || !roadsOk) return {}
  return {
    plot: s.plot,
    roads: s.roads,
    type: s.type === 'office' ? 'office' : 'condo',
    bigUnits: Boolean(s.bigUnits),
    station: Boolean(s.station),
    assumptions: { ...DEFAULT_ASSUMPTIONS, ...(s.assumptions ?? {}) },
    // Added in version 1.1. Data saved before it has none of these.
    maxFloors: Number.isInteger(s.maxFloors) && s.maxFloors! >= 1 && s.maxFloors! <= MAX_OWN_FLOORS ? s.maxFloors! : null,
    mix: Array.isArray(s.mix) && mixProblem(s.mix) === null ? s.mix.map(({ size, share }) => ({ size, share })) : null,
    rates: s.rates && typeof s.rates === 'object'
      ? { useLow: rate(s.rates.useLow), useHigh: rate(s.rates.useHigh), parkingLow: rate(s.rates.parkingLow), parkingHigh: rate(s.rates.parkingHigh) }
      : null,
    demo: s.demo === 'a' || s.demo === 'c' ? s.demo : null,
  }
}

export const GUIDE_KEY = 'bpc-guide-done'
const INPUTS_KEY = 'yor9-inputs'

function savedLayout(): string | null {
  try {
    return localStorage.getItem(LAYOUT_KEY)
  } catch {
    return null // no storage, for example in the tests
  }
}

function stored(key: string): boolean {
  try {
    return localStorage.getItem(key) !== null
  } catch {
    return true
  }
}
/** The guide opens until the user finishes or skips it, also after a reload. */
const SHOW_GUIDE = !stored(GUIDE_KEY)
/** First visit: nothing saved yet. Start on an empty map. */
const FIRST_VISIT = SHOW_GUIDE && !stored(INPUTS_KEY)

/** Same width as the phone layout in styles.css. */
export const PHONE = '(max-width: 639px)'
export const onPhone = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(PHONE).matches

export const useStore = create<State>()(
  persist(
    (set, get) => ({
  // The first visit opens on an empty map with the guide. Later visits open on the saved plot or the example.
  plot: FIRST_VISIT ? null : first.ring,
  roads: FIRST_VISIT ? [] : first.roads,
  type: 'condo',
  bigUnits: false,
  station: false,
  assumptions: DEFAULT_ASSUMPTIONS,
  maxFloors: null,
  mix: null,
  rates: null,
  demo: FIRST_VISIT ? null : 'a',
  drawing: null,
  design: 'max',
  view: FIRST_VISIT ? 'map' : 'split',
  stacked: savedLayout() === 'stacked',
  showEnvelope: true,
  showSurroundings: true,
  showRemoved: true,
  leftOpen: true,
  // A phone shows one panel at a time.
  rightOpen: !onPhone(),
  focus: { n: 1, points: first.ring },
  mapCentre: first.ring[0],
  rulesOpen: false,
  roadSearch: 'idle',
  lastFix: null,
  guide: SHOW_GUIDE ? 0 : null,
  drawWarning: null,
  applySuggested: () =>
    set((s) => ({
      plot: SUGGESTED, roads: SUGGESTED_ROADS, demo: null, drawing: null, drawWarning: null, design: 'max', roadSearch: 'idle',
      view: s.view === 'map' ? 'split' : s.view, focus: { n: s.focus.n + 1, points: SUGGESTED },
    })),
  endGuide: () => {
    try {
      localStorage.setItem(GUIDE_KEY, '1')
    } catch {
      // Private mode: the guide can open again next time.
    }
    set({ guide: null })
  },

  loadDemo: (id) => {
    const d = DEMOS.find((x) => x.id === id)!
    set({ roadSearch: 'idle', lastFix: null, plot: d.ring, roads: d.roads, demo: id, drawing: null, design: 'max', focus: { n: get().focus.n + 1, points: d.ring } })
  },
  // Drawing needs the map. Split keeps the 3D view visible too.
  startDrawing: () => set((s) => ({ drawing: [], drawWarning: null, rulesOpen: false, view: s.view === '3d' ? 'split' : s.view })),
  addPoint: (p) =>
    set((s) => {
      if (!s.drawing) return {}
      // In the guide, each corner must stay near the suggested plot.
      if (s.guide !== null && STEPS[s.guide]?.id === 'corners') {
        const c = checkCorner(s.drawing, p)
        return { drawing: [...s.drawing, c.point], drawWarning: c.warning }
      }
      return { drawing: [...s.drawing, p] }
    }),
  undoPoint: () => set((s) => (s.drawing ? { drawing: s.drawing.slice(0, -1) } : {})),
  finishDrawing: () => {
    const s = get()
    if (!s.drawing || s.drawing.length < 3) return
    // On a phone, close the panel so that the new plot is free.
    if (onPhone()) set({ leftOpen: false, rightOpen: false })
    set({ plot: s.drawing, roads: [], demo: null, drawing: null, lastFix: null, drawWarning: null, design: 'max', view: s.view === 'map' ? 'split' : s.view, focus: { n: s.focus.n + 1, points: s.drawing } })
    void get().findRoads()
  },
  findRoads: async () => {
    const plot = get().plot
    if (!plot) return
    set({ roadSearch: 'searching' })
    try {
      // Loaded on demand: the tile reader is not needed for the first screen.
      const { loadSurroundings, radiusFor } = await import('../site/surroundings')
      const centre: LngLat = [plot.reduce((a, p) => a + p[0], 0) / plot.length, plot.reduce((a, p) => a + p[1], 0) / plot.length]
      const found = guessRoads(plot, await loadSurroundings(centre, radiusFor(plot, centre)))
      if (get().plot !== plot) return // the plot changed during the search
      // Keep the roads that the user marked or changed. Replace only earlier guesses.
      set((x) => {
        const own = x.roads.filter((r) => !r.guess)
        const roads = [...own, ...found.filter((g) => !own.some((r) => r.edge === g.edge))].sort((a, b) => a.edge - b.edge)
        return { roads, roadSearch: found.length ? 'found' : 'none' }
      })
    } catch {
      if (get().plot === plot) set({ roadSearch: 'failed' })
    }
  },
  fixPlot: (plot, why) => {
    const s = get()
    if (!s.plot) return
    // The edges change, so the road marks of the old outline do not apply. Look for roads again.
    set({ plot, roads: [], demo: null, design: 'max', lastFix: { why, plot: s.plot, roads: s.roads }, focus: { n: s.focus.n + 1, points: plot } })
    void get().findRoads()
  },
  takePlot: (plot, why) => {
    set((s) => ({
      plot, roads: [], demo: null, drawing: null, design: 'max', view: s.view === 'map' ? 'split' : s.view,
      lastFix: s.plot ? { why, plot: s.plot, roads: s.roads } : null,
      focus: { n: s.focus.n + 1, points: plot },
    }))
    void get().findRoads()
  },
  fixRoad: (edge, why) =>
    set((s) => ({
      lastFix: s.plot ? { why, plot: s.plot, roads: s.roads } : null,
      roads: [...s.roads.filter((r) => r.edge !== edge), { edge, width: DEFAULT_ROAD, guess: 'the longest edge, assumed by the auto-fix' }].sort((a, b) => a.edge - b.edge),
    })),
  undoFix: () => {
    const fix = get().lastFix
    if (fix) set((s) => ({ plot: fix.plot, roads: fix.roads, demo: null, roadSearch: 'idle', lastFix: null, focus: { n: s.focus.n + 1, points: fix.plot } }))
  },
  cancelDrawing: () => set({ drawing: null, drawWarning: null }),
  clear: () => set({ plot: null, roads: [], demo: null, drawing: null, roadSearch: 'idle', lastFix: null }),
  moveCorner: (i, p) => set((s) => (s.plot ? { plot: s.plot.map((q, k) => (k === i ? p : q)), demo: null, lastFix: null } : {})),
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
        : [...s.roads, { edge, width: DEFAULT_ROAD }].sort((a, b) => a.edge - b.edge),
    })),
  // A width that the user enters is no longer a guess.
  setRoadWidth: (edge, width) => set((s) => ({ roads: s.roads.map((r) => (r.edge === edge ? { edge, width } : r)) })),
  set: (patch) => {
    // On a phone, a panel that opens closes the other one.
    if (onPhone()) {
      if (patch.rightOpen) patch = { ...patch, leftOpen: false }
      else if (patch.leftOpen) patch = { ...patch, rightOpen: false }
    }
    set(patch)
  },
  moveTo: (points) => set((s) => ({ focus: { n: s.focus.n + 1, points } })),
    }),
    {
      name: INPUTS_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => Object.fromEntries(SAVED.map((k) => [k, s[k]])) as Saved,
      // Open the map on the saved plot.
      merge: (raw, current) => {
        const saved = readSaved(raw)
        const plot = saved.plot === undefined ? current.plot : saved.plot
        return {
          ...current,
          ...saved,
          focus: { n: current.focus.n + 1, points: plot ?? current.focus.points },
          mapCentre: plot?.[0] ?? current.mapCentre,
        }
      },
    },
  ),
)
