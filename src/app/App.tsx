import { lazy, Suspense, useState } from 'react'
import { clampSplit, savedSplit, SplitHandle } from './SplitHandle'
import { useNarrow, useStacked } from '../state/layout'
import { InputsPanel } from '../features/inputs/InputsPanel'
import { ResultsPanel } from '../features/results/ResultsPanel'
import { RulesModal } from '../features/rules-modal/RulesModal'
import { Guide } from '../features/tour/Guide'
import { APP_NAME } from './brand'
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
  const { view, set, leftOpen, rightOpen, guide, rulesOpen } = useStore()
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
          {VIEWS.map((v) => (
            <span key={v.id} className="view-item">
              <button aria-pressed={view === v.id} onClick={() => set({ view: v.id })}>{v.label}</button>
              {/* A floating menu under "Map + 3D" chooses its layout. Narrow screens always stack. */}
              {v.id === 'split' && view === 'split' && !narrow && (
                <span className="layout-menu" role="group" aria-label="Map + 3D layout">
                  <button aria-pressed={!stacked} onClick={() => setLayout(false)} title="Map on the left, 3D on the right">
                    <svg viewBox="0 0 16 16" aria-hidden><rect x="1.5" y="2.5" width="13" height="11" rx="1.5" /><line x1="8" y1="2.5" x2="8" y2="13.5" /></svg>
                    Side by side
                  </button>
                  <button aria-pressed={stacked} onClick={() => setLayout(true)} title="Map above, 3D below">
                    <svg viewBox="0 0 16 16" aria-hidden><rect x="1.5" y="2.5" width="13" height="11" rx="1.5" /><line x1="1.5" y1="8" x2="14.5" y2="8" /></svg>
                    Stacked
                  </button>
                </span>
              )}
            </span>
          ))}
        </div>
        <button className="help-btn" aria-pressed={guide !== null} onClick={() => set({ guide: 0, rulesOpen: false })} title="A step-by-step tour: draw a plot and read the result">
          <span aria-hidden>▶</span>Tour
        </button>
      </header>
      <main className={`${leftOpen ? '' : 'left-closed'} ${rightOpen ? '' : 'right-closed'}`}>
        <section className={`views view-${view}${view === 'split' && stacked ? ' stacked' : ''}`} style={{ '--split': `${split * 100}%` } as React.CSSProperties}>
          <Suspense fallback={<div className="map loading">Loading the map…</div>}><PlotMap /></Suspense>
          <Suspense fallback={<div className="scene loading">Loading 3D…</div>}><Scene3D /></Suspense>
          {view === 'split' && <SplitHandle split={split} onChange={setSplit} />}
        </section>
        <InputsPanel />
        <ResultsPanel />
        <RulesModal />
        <Guide />
      </main>
    </div>
  )
}
