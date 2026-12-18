/** Sends the inputs to the worker. Only the newest answer is used. */
import { create } from 'zustand'
import { makeFrame, toLocal, type Frame } from '../geometry/project'
import { outlineProblem } from '../geometry/measure'
import type { More } from '../designs/more'
import type { RoadEdge, Ring, SolveInput, SolveResult } from '../rules/types'
import { zoneCheck, type ZoneStatus } from '../site/zones'
import { useStore } from './store'

export type Solved = {
  busy: boolean
  zone: ZoneStatus | null
  /** Plot that belongs to the result. */
  frame: Frame | null
  ring: Ring | null
  roads: RoadEdge[]
  result: SolveResult | null
  /** What would let the user build more. null = not calculated yet. */
  more: More[] | null
}

export const useSolved = create<Solved>(() => ({ busy: false, zone: null, frame: null, ring: null, roads: [], result: null, more: null }))

type Job = { id: number; input: SolveInput; meta: Pick<Solved, 'frame' | 'ring' | 'roads' | 'zone'> }

let worker: Worker | null = null
let latest = 0
let running: Job | null = null
let waiting: Job | null = null
let watchdog = 0

function startWorker() {
  worker = new Worker(new URL('../worker/solve.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (e: MessageEvent<{ id: number; result: SolveResult }>) => finish(e.data.id, e.data.result)
  worker.onerror = () => running && finish(running.id, { ok: false, reason: 'Cannot calculate this outline.' })
}

function finish(id: number, result: SolveResult) {
  clearTimeout(watchdog)
  const job = running
  running = null
  if (job && id === latest) {
    useSolved.setState({ ...job.meta, result, busy: false })
    askMore(job, result)
  }
  else if (job && !waiting) useSolved.setState({ busy: false })
  // During a corner drag, show intermediate results, then continue with the newest input.
  else if (job) useSolved.setState({ ...job.meta, result })
  dispatch()
}

// "What would let you build more" runs in its own worker, after the result shows and the input is quiet.
const MORE_DELAY = 500
let moreWorker: Worker | null = null
let moreTimer = 0

function stopMore() {
  clearTimeout(moreTimer)
  useSolved.setState({ more: null })
}

function askMore(job: Job, base: SolveResult) {
  clearTimeout(moreTimer)
  if (!base.ok) return
  moreTimer = window.setTimeout(() => {
    if (!moreWorker) {
      moreWorker = new Worker(new URL('../worker/more.worker.ts', import.meta.url), { type: 'module' })
      moreWorker.onmessage = (e: MessageEvent<{ id: number; more: More[] }>) => {
        if (e.data.id === latest) useSolved.setState({ more: e.data.more })
      }
      moreWorker.onerror = () => useSolved.setState({ more: [] })
    }
    moreWorker.postMessage({ id: job.id, input: job.input, base })
  }, MORE_DELAY)
}

function dispatch() {
  if (running || !waiting) return
  if (!worker) startWorker()
  running = waiting
  waiting = null
  worker!.postMessage({ id: running.id, input: running.input })
  watchdog = window.setTimeout(() => {
    worker?.terminate()
    worker = null
    if (running) finish(running.id, { ok: false, reason: 'The calculation took too long. Make the outline simpler.' })
  }, 15_000)
}

function update() {
  const s = useStore.getState()
  const id = ++latest
  waiting = null
  stopMore()
  const stop = (patch: Partial<Solved>) => useSolved.setState({ busy: false, result: null, zone: null, ring: null, frame: null, roads: [], ...patch })
  if (!s.plot) return stop({})
  const frame = makeFrame(s.plot)
  const ring = s.plot.map((p) => toLocal(frame, p))
  const problem = outlineProblem(ring)
  if (problem) return stop({ frame, ring, roads: s.roads, result: { ok: false, reason: problem } })
  const zone = zoneCheck(s.plot)
  if (zone.status !== 'inside') return stop({ frame, ring, roads: s.roads, zone })
  waiting = {
    id,
    input: { plot: ring, roads: s.roads, type: s.type, bigUnits: s.bigUnits, station: s.station, assumptions: s.assumptions, maxFloors: s.maxFloors, mix: s.type === 'condo' ? s.mix : null },
    meta: { frame, ring, roads: s.roads, zone },
  }
  useSolved.setState({ busy: true, zone })
  dispatch()
}

export function startSolver() {
  const keys = ['plot', 'roads', 'type', 'bigUnits', 'station', 'assumptions', 'maxFloors', 'mix'] as const
  update()
  return useStore.subscribe((s, prev) => {
    if (keys.some((k) => s[k] !== prev[k])) update()
  })
}
