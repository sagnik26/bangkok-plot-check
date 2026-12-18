/** Step-by-step guide with a spotlight on the real control of each step. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { DEMOS } from '../../site/demos'
import { useSolved } from '../../state/solver'
import { onPhone, useStore } from '../../state/store'
import { outlineProblem } from '../../geometry/measure'
import { SUGGESTED } from '../../state/tour/area'
import { advance, needsFix, stepIndex, STEPS, type GuideContext } from '../../state/tour/steps'

type Box = { left: number; top: number; width: number; height: number }
const PAD = 6
const GAP = 14
const CARD = 340

/** About 2.5 km around example plot A: wide enough to show where zone ย.9 ends. */
function zoneView(): [number, number][] {
  const ring = DEMOS[0].ring
  const lng = ring.reduce((a, p) => a + p[0], 0) / ring.length
  const lat = ring.reduce((a, p) => a + p[1], 0) / ring.length
  const d = 0.012
  return [[lng - d, lat - d], [lng + d, lat + d]]
}

/** The suggested plot with space around it, so the user sees the streets next to it. */
function areaView(): [number, number][] {
  const lng = SUGGESTED.map((p) => p[0]), lat = SUGGESTED.map((p) => p[1])
  const m = 0.0012
  return [[Math.min(...lng) - m, Math.min(...lat) - m], [Math.max(...lng) + m, Math.max(...lat) + m]]
}

/** Seconds before the guide replaces a plot that cannot be used. */
const FIX_DELAY = 4

function sameBox(a: Box | null, b: Box | null) {
  return a === b || (!!a && !!b && a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height)
}

/** Where the card goes: beside the target if there is room, else below, above or inside it. */
function place(t: Box | null, card: { w: number; h: number }, inside: boolean) {
  const W = window.innerWidth, H = window.innerHeight
  const clampX = (x: number) => Math.max(12, Math.min(x, W - card.w - 12))
  const clampY = (y: number) => Math.max(12, Math.min(y, H - card.h - 12))
  if (!t) return { left: (W - card.w) / 2, top: (H - card.h) / 2 }
  // Inside a large target: the lower right corner, away from the middle where the user works.
  if (inside) return { left: clampX(t.left + t.width - card.w - 24), top: clampY(t.top + t.height - card.h - 24) }
  if (t.left + t.width + GAP + card.w < W - 12) return { left: t.left + t.width + GAP, top: clampY(t.top) }
  if (t.left - GAP - card.w > 12) return { left: t.left - GAP - card.w, top: clampY(t.top) }
  if (t.top + t.height + GAP + card.h < H - 12) return { left: clampX(t.left), top: clampY(t.top + t.height + GAP) }
  if (t.top - GAP - card.h > 12) return { left: clampX(t.left), top: clampY(t.top - GAP - card.h) }
  return { left: clampX(t.left + (t.width - card.w) / 2), top: clampY(t.top + t.height - card.h - 24) }
}

function useContext(): GuideContext {
  const s = useStore()
  const { ring, zone, result } = useSolved()
  const shape = s.plot && ring ? outlineProblem(ring) : null
  const zoneProblem =
    zone?.status === 'outside' ? 'The plot is outside zone ย.9.' : zone?.status === 'partial' ? 'Part of the plot is outside zone ย.9.' : null
  return {
    drawing: s.drawing !== null,
    drawingPoints: s.drawing?.length ?? 0,
    hasPlot: s.plot !== null,
    plotReady: Boolean(s.plot && ring && !shape && zone?.status === 'inside'),
    plotProblem: shape ?? zoneProblem,
    roads: s.roads.length,
    roadSearch: s.roadSearch,
    limit: result?.ok ? result.limit : null,
    passingDesigns: result?.ok ? result.designs.filter((d) => d.passes).length : 0,
    type: s.type,
  }
}

export function Guide() {
  const { guide, set, endGuide, loadDemo, moveTo, plot, drawWarning, applySuggested } = useStore()
  const c = useContext()
  const step = guide === null ? null : STEPS[guide]
  const [box, setBox] = useState<Box | null>(null)
  const [size, setSize] = useState({ w: CARD, h: 200 })
  const [fixIn, setFixIn] = useState<number | null>(null)
  const card = useRef<HTMLDivElement>(null)

  // Move on when the action of a "do" step is complete, or back when it is undone.
  const key = JSON.stringify(c)
  useEffect(() => {
    if (guide === null) return
    const next = advance(guide, c)
    if (next !== guide) set({ guide: next })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guide, key])

  // A drawn plot that cannot be used: warn, count down, then use the suggested plot.
  const fix = guide !== null && needsFix(guide, c)
  useEffect(() => {
    if (!fix) {
      setFixIn(null)
      return
    }
    setFixIn(FIX_DELAY)
    const timer = setInterval(() => setFixIn((n) => (n === null ? null : n - 1)), 1000)
    return () => clearInterval(timer)
  }, [fix, c.plotProblem])
  useEffect(() => {
    if (fixIn === 0) {
      setFixIn(null)
      applySuggested()
    }
  }, [fixIn, applySuggested])

  // Prepare the page so that the target of the step is visible.
  useEffect(() => {
    const setup = step?.setup
    if (!setup) return
    const patch: Parameters<typeof set>[0] = {}
    // A phone has one view at a time, so the 3D step needs the 3D view.
    if (setup.view) patch.view = onPhone() && step.target === 'scene' ? '3d' : setup.view
    if (setup.leftOpen !== undefined) patch.leftOpen = setup.leftOpen
    if (setup.rightOpen !== undefined) patch.rightOpen = setup.rightOpen
    // On a phone, an open sheet covers half of the map.
    if (onPhone() && step.target === 'map') patch.leftOpen = patch.rightOpen = false
    set(patch)
    if (setup.showZone) moveTo(zoneView())
    if (setup.showArea) moveTo(areaView())
    if (setup.openChecklist) {
      const details = () => document.querySelector<HTMLDetailsElement>('[data-tour="checklist"]')
      const t = setTimeout(() => {
        const el = details()
        if (el) el.open = true
      }, 50)
      // The guide opened Details only to show the checklist. Close it again when the step ends,
      // with Next, Back or the end of the guide, so that the panel stays short.
      return () => {
        clearTimeout(t)
        const el = details()
        if (el) el.open = false
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step?.id])

  // The target can be below the visible part of a panel, mostly in the short sheet of a phone.
  useEffect(() => {
    if (!step?.target) return
    const t = setTimeout(() => {
      const el = document.querySelector(`.panel [data-tour="${step.target}"]`)
      el?.scrollIntoView({ block: 'nearest' })
    }, 120)
    return () => clearTimeout(t)
  }, [step])

  // Follow the target on the screen: panels open, views change and the map moves.
  useEffect(() => {
    if (!step) return
    let frame = 0
    const tick = () => {
      const el = step.target ? document.querySelector(`[data-tour="${step.target}"]`) : null
      const r = el?.getBoundingClientRect()
      const next = r && r.width > 0 && r.height > 0 ? { left: r.left, top: r.top, width: r.width, height: r.height } : null
      setBox((old) => (sameBox(old, next) ? old : next))
      frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [step])

  // Measure the card after each render. setSize runs only when the size changed, so it cannot loop.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const el = card.current
    if (el && (el.offsetWidth !== size.w || el.offsetHeight !== size.h)) setSize({ w: el.offsetWidth, h: el.offsetHeight })
  })

  useEffect(() => {
    if (guide === null) return
    const keydown = (e: KeyboardEvent) => e.key === 'Escape' && endGuide()
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  }, [guide, endGuide])

  const at = useMemo(() => place(box, size, step?.placement === 'inside'), [box, size, step?.placement])
  if (guide === null || !step) return null

  const welcome = step.id === 'welcome'
  const last = guide === STEPS.length - 1
  const canNext = step.canNext?.(c) ?? step.kind === 'look'
  const useGreen = () => {
    applySuggested()
    set({ guide: stepIndex('roads') })
  }
  const hole = box && {
    left: box.left - PAD,
    top: box.top - PAD,
    width: box.width + PAD * 2,
    height: box.height + PAD * 2,
  }

  return (
    <div className="guide-layer">
      {hole ? <div className="guide-hole" style={hole} /> : <div className="guide-dim" />}
      <div ref={card} className="guide-card" role="dialog" aria-modal="false" aria-labelledby="guide-title" style={at}>
        <div className="guide-top">
          <span>{welcome ? 'Guide' : `Step ${guide} of ${STEPS.length - 1}`}</span>
          {!welcome && <button className="ghost" onClick={endGuide}>Skip guide</button>}
        </div>
        <h3 id="guide-title">{step.title}</h3>
        {fix ? (
          <div className="guide-warn" role="alert">
            <strong>This plot cannot be used.</strong> {c.plotProblem}
            <br />
            The guide uses the green plot instead{fixIn !== null && fixIn > 0 ? ` in ${fixIn} s` : ''}.
            <div className="guide-warn-actions">
              <button className="primary" onClick={applySuggested}>Use the green plot now</button>
              <button onClick={() => useStore.getState().startDrawing()}>Draw again</button>
            </div>
          </div>
        ) : (
          <>
            {step.id === 'corners' && c.drawing && drawWarning && (
              <div className="guide-warn" role="alert"><strong>Corner moved.</strong> {drawWarning}</div>
            )}
            <p>{step.body(c)}</p>
          </>
        )}
        {step.kind === 'do' && !fix && !canNext && <p className="guide-wait">Waiting for you…</p>}
        {step.skipLabel && !fix && !(step.id === 'roads' && c.roads > 0) && (
          <button className="link guide-skip" onClick={useGreen}>{step.skipLabel}</button>
        )}
        {welcome ? (
          <div className="guide-welcome">
            <button className="primary" onClick={() => set({ guide: 1 })}>Start the guide</button>
            <button className="ghost" onClick={() => { if (!plot) loadDemo('a'); set({ view: 'split' }); endGuide() }}>Skip</button>
          </div>
        ) : (
          <div className="guide-nav">
            <button onClick={() => set({ guide: Math.max(1, guide - 1) })} disabled={guide <= 1}>Back</button>
            <div className="guide-dots" aria-hidden>
              {STEPS.slice(1).map((s, k) => <i key={s.id} className={k + 1 === guide ? 'on' : k + 1 < guide ? 'past' : ''} />)}
            </div>
            {last ? (
              <button className="primary" onClick={endGuide}>Finish</button>
            ) : step.kind === 'look' || canNext ? (
              <button className="primary" disabled={!canNext} onClick={() => set({ guide: guide + 1 })}>Next</button>
            ) : (
              <span className="guide-spacer" />
            )}
          </div>
        )}
      </div>
    </div>
  )
}
