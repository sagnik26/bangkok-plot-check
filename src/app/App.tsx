import { lazy, Suspense, useState } from 'react'
import { clampSplit, savedSplit, SplitHandle } from './SplitHandle'
import { useNarrow, usePhone, useShownView, useStacked } from '../state/layout'
import { DrawBar } from '../components/DrawBar'
import { FinderPanel } from '../features/finder/FinderPanel'
import { InputsPanel } from '../features/inputs/InputsPanel'
import { ResultsPanel } from '../features/results/ResultsPanel'
import { RulesModal } from '../features/rules-modal/RulesModal'
import { Guide } from '../features/tour/Guide'
import { APP_NAME } from './brand'
import { useFinder } from '../state/finder'
import { LAYOUT_KEY, useStore, type View } from '../state/store'

// The map and 3D libraries are large. The panels show first.
const PlotMap = lazy(() => import('../features/map/PlotMap').then((m) => ({ default: m.PlotMap })))
const Scene3D = lazy(() => import('../features/scene/Scene3D').then((m) => ({ default: m.Scene3D })))

const VIEWS: { id: View; label: string }[] = [
  { id: 'map', label: 'Map' },
  { id: 'split', label: 'Map + 3D' },
  { id: '3d', label: '3D' },
]

export function App() {
  const { set, leftOpen, rightOpen, guide, rulesOpen } = useStore()
  const drawing = useStore((s) => s.drawing !== null)
  const finding = useFinder((f) => f.open)
  const view = useShownView()
  const phone = usePhone()
  const [split, setSplit] = useState(savedSplit)
  const narrow = useNarrow()
  const stacked = useStacked()
  const setLayout = (stack: boolean) => {
    set({ stacked: stack })
    localStorage.setItem(LAYOUT_KEY, stack ? 'stacked' : 'side')
    // The two layouts have different limits for the bar.
    setSplit((v) => clampSplit(v))
    // The map changes shape, so fit the plot again. Wait two frames: the map takes its new size
    // in the first frame, and a fit before that uses the old size.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const { plot, moveTo } = useStore.getState()
        if (plot?.length) moveTo(plot)
      }),
    )
  }
  return (
    <div className="app">
      <header>
        <div className="header-left">
          <h1>{APP_NAME}</h1>
          <span className="zone-tag" title="The tool checks plots in zone ย.9 of the 2013 Bangkok city plan only">(Zone ย.9)</span>
          <button className="rules-btn" aria-pressed={rulesOpen} aria-haspopup="dialog" onClick={() => set({ rulesOpen: true })} data-tour="rules" title="The zone ย.9 rules, with the values for your plot and their sources">
            <span aria-hidden>§</span>Rules
          </button>
        </div>
        <div className="view-switch" role="group" aria-label="View">
          {/* A phone shows one view at a time. */}
          {VIEWS.filter((v) => !phone || v.id !== 'split').map((v) => (
            <button key={v.id} aria-pressed={view === v.id} onClick={() => set({ view: v.id })}>{v.label}</button>
          ))}
          {/* A floating menu beside the view switch chooses the Map + 3D layout. It takes no room on the map.
              Narrow screens always stack. */}
          {view === 'split' && !narrow && (
            <span className="layout-menu" role="group" aria-label="Map + 3D layout">
              <button aria-pressed={!stacked} onClick={() => setLayout(false)} aria-label="Side by side" title="Side by side: map on the left, 3D on the right">
                <svg viewBox="0 0 16 16" aria-hidden><rect x="1.5" y="2.5" width="13" height="11" rx="1.5" /><line x1="8" y1="2.5" x2="8" y2="13.5" /></svg>
              </button>
              <button aria-pressed={stacked} onClick={() => setLayout(true)} aria-label="Stacked" title="Stacked: map above, 3D below">
                <svg viewBox="0 0 16 16" aria-hidden><rect x="1.5" y="2.5" width="13" height="11" rx="1.5" /><line x1="1.5" y1="8" x2="14.5" y2="8" /></svg>
              </button>
            </span>
          )}
        </div>
        <button className="help-btn" aria-pressed={guide !== null} onClick={() => set({ guide: 0, rulesOpen: false })} title="A step-by-step tour: draw a plot and read the result">
          <span aria-hidden>▶</span>Tour
        </button>
      </header>
      <main className={`${leftOpen ? '' : 'left-closed'} ${rightOpen ? '' : 'right-closed'}${narrow && drawing ? ' drawing' : ''}`}>
        <section className={`views view-${view}${view === 'split' && stacked ? ' stacked' : ''}`} style={{ '--split': `${split * 100}%` } as React.CSSProperties}>
          <Suspense fallback={<div className="map loading">Loading the map…</div>}><PlotMap /></Suspense>
          <Suspense fallback={<div className="scene loading">Loading 3D…</div>}><Scene3D /></Suspense>
          {view === 'split' && <SplitHandle split={split} onChange={setSplit} />}
        </section>
        {/* On a phone or a tablet the map needs the room while the user draws: a small bar takes the place of the panels. */}
        {narrow && drawing ? <DrawBar /> : (
          <>
            {phone && (
              <nav className="sheet-tabs" aria-label="Panels">
                <button aria-expanded={leftOpen} onClick={() => set({ leftOpen: !leftOpen })}>{finding ? 'Find a plot' : 'Your plot'}</button>
                <button aria-expanded={rightOpen} onClick={() => set({ rightOpen: !rightOpen })}>What you can build</button>
              </nav>
            )}
            {finding ? <FinderPanel /> : <InputsPanel />}
            <ResultsPanel />
          </>
        )}
        <RulesModal />
        <Guide />
      </main>
    </div>
  )
}
