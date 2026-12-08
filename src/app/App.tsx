import { lazy, Suspense, useState } from 'react'
import { savedSplit, SplitHandle } from './SplitHandle'
import { InputsPanel } from '../features/inputs/InputsPanel'
import { ResultsPanel } from '../features/results/ResultsPanel'
import { SectionView } from '../features/section/SectionView'
import { RulesModal } from '../features/rules-modal/RulesModal'
import { Guide } from '../features/tour/Guide'
import { APP_NAME } from './brand'
import { useStore, type View } from '../state/store'

// The map and 3D libraries are large. The panels show first.
const PlotMap = lazy(() => import('../features/map/PlotMap').then((m) => ({ default: m.PlotMap })))
const Scene3D = lazy(() => import('../features/scene/Scene3D').then((m) => ({ default: m.Scene3D })))

const VIEWS: { id: View; label: string }[] = [
  { id: 'map', label: 'Map' },
  { id: 'split', label: 'Map + 3D' },
  { id: '3d', label: '3D' },
  { id: 'section', label: 'Section' },
]

export function App() {
  const { view, set, leftOpen, rightOpen, guide, rulesOpen } = useStore()
  const [split, setSplit] = useState(savedSplit)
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
            <button key={v.id} aria-pressed={view === v.id} onClick={() => set({ view: v.id })}>{v.label}</button>
          ))}
        </div>
        <button className="help-btn" aria-pressed={guide !== null} onClick={() => set({ guide: 0, rulesOpen: false })} title="A step-by-step tour: draw a plot and read the result">
          <span aria-hidden>▶</span>Tour
        </button>
      </header>
      <main className={`${leftOpen ? '' : 'left-closed'} ${rightOpen ? '' : 'right-closed'}`}>
        <section className={`views view-${view}`} style={{ '--split': `${split * 100}%` } as React.CSSProperties}>
          <Suspense fallback={<div className="map loading">Loading the map…</div>}><PlotMap /></Suspense>
          <Suspense fallback={<div className="scene loading">Loading 3D…</div>}><Scene3D /></Suspense>
          {view === 'split' && <SplitHandle split={split} onChange={setSplit} />}
          {view === 'section' && <SectionView />}
        </section>
        <InputsPanel />
        <ResultsPanel />
        <RulesModal />
        <Guide />
      </main>
    </div>
  )
}
