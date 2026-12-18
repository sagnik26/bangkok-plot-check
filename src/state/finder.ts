/** The "Find a plot" panel: the search, the matches and the chosen match. */
import { create } from 'zustand'
import dataUrl from '../../constants/data/open-ground.bin?url'
import type { FindInput, Found, Match, SizeUnit } from '../site/finder'
import type { LngLat } from '../rules/types'
import { onPhone, useStore } from './store'

type Form = { unit: SizeUnit; /** Plot size in the unit. */ amount: number; minRoad: number; near: boolean }

type State = {
  open: boolean
  form: Form
  setForm: (patch: Partial<Form>) => void
  status: 'idle' | 'searching' | 'done' | 'failed'
  matches: Match[]
  /** The list has the first matches only. */
  more: boolean
  /** The search that the matches belong to. */
  asked: FindInput | null
  chosen: number | null
  show: () => void
  hide: () => void
  search: (input: FindInput) => void
  choose: (i: number) => void
  goTo: (at: LngLat) => void
  /** Put the chosen match on the map as the plot. */
  take: () => void
}

let worker: Worker | null = null
let latest = 0

/** Half the side of the area to show around a place, in degrees. About 350 m. */
const VIEW = 0.0032
const around = ([lng, lat]: LngLat): LngLat[] => [[lng - VIEW, lat - VIEW], [lng + VIEW, lat + VIEW]]
const mapView = () => {
  const s = useStore.getState()
  if (s.view === '3d') s.set({ view: 'split' })
}

export const useFinder = create<State>((set, get) => ({
  open: false,
  form: { unit: 'm2', amount: 800, minRoad: 0, near: false },
  setForm: (patch) => set((s) => ({ form: { ...s.form, ...patch } })),
  status: 'idle',
  matches: [],
  more: false,
  asked: null,
  chosen: null,
  show: () => {
    set({ open: true })
    useStore.getState().set({ leftOpen: true })
    mapView()
  },
  hide: () => set({ open: false, chosen: null }),
  search: (input) => {
    const id = ++latest
    set({ status: 'searching', matches: [], more: false, chosen: null, asked: input })
    if (!worker) {
      worker = new Worker(new URL('../worker/find.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (e: MessageEvent<{ id: number; found: Found | null }>) => {
        if (e.data.id !== latest) return
        const found = e.data.found
        if (!found) return set({ status: 'failed' })
        set({ status: 'done', ...found })
        if (found.matches.length) useStore.getState().moveTo(found.matches.flatMap((m) => m.ring))
      }
      worker.onerror = () => {
        worker?.terminate()
        worker = null
        set({ status: 'failed' })
      }
    }
    mapView()
    worker.postMessage({ id, input, url: new URL(dataUrl, location.href).href })
  },
  choose: (i) => {
    const match = get().matches[i]
    if (!match) return
    set({ chosen: i, open: true })
    mapView()
    const [[ax, ay], , [bx, by]] = match.ring
    // Show the streets around the match too.
    useStore.getState().moveTo([...match.ring, ...around([(ax + bx) / 2, (ay + by) / 2]).map(([x, y]): LngLat => [x * 0.4 + ((ax + bx) / 2) * 0.6, y * 0.4 + ((ay + by) / 2) * 0.6])])
  },
  goTo: (at) => {
    // The user looks at one place now, so search there.
    get().setForm({ near: true })
    mapView()
    useStore.getState().moveTo(around(at))
  },
  take: () => {
    const { matches, chosen } = get()
    if (chosen === null || !matches[chosen]) return
    set({ open: false, chosen: null })
    useStore.getState().takePlot(matches[chosen].ring, `The plot is now possible plot ${chosen + 1}.`)
    if (onPhone()) useStore.getState().set({ leftOpen: false })
  },
}))

// The guide and a new drawing use the left panel.
useStore.subscribe((s, prev) => {
  if ((s.guide !== null && prev.guide === null) || (s.drawing && !prev.drawing)) useFinder.getState().hide()
})
