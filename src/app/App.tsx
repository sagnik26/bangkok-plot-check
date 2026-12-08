import { lazy, Suspense } from 'react'
import { InputsPanel } from '../ui/InputsPanel'
import { ResultsPanel } from '../ui/ResultsPanel'
import { DEMOS } from './demos'
import { useStore, type View } from './store'

// The map and 3D libraries are large. The panels show first.
const PlotMap = lazy(() => import('../map/PlotMap').then((m) => ({ default: m.PlotMap })))
const Scene3D = lazy(() => import('../scene/Scene3D').then((m) => ({ default: m.Scene3D })))

const VIEWS: { id: View; label: string }[] = [
  { id: 'map', label: 'Map' },
  { id: 'split', label: 'Map + 3D' },
  { id: '3d', label: '3D' },
]

export function App() {
  const { view, demo, loadDemo, set, leftOpen, rightOpen, story } = useStore()
  return (
    <div className="app">
      <header>
        <h1>ย.9 Plot Feasibility</h1>
        <div className="view-switch" role="group" aria-label="View">
          {VIEWS.map((v) => (
            <button key={v.id} aria-pressed={view === v.id} onClick={() => set({ view: v.id })}>{v.label}</button>
          ))}
        </div>
        <nav aria-label="Examples">
          <span>Examples:</span>
          {DEMOS.map((d) => (
            <button key={d.id} className="link" aria-pressed={demo === d.id} onClick={() => loadDemo(d.id)}>{d.label.replace('Demo ', '')}</button>
          ))}
        </nav>
        <p>Early check only. Not legal advice.</p>
      </header>
      <main className={`${leftOpen ? '' : 'left-closed'} ${rightOpen ? '' : 'right-closed'} ${story !== null ? 'story-open' : ''}`}>
        <section className={`views view-${view}`}>
          <Suspense fallback={<div className="map loading">Loading the map…</div>}><PlotMap /></Suspense>
          <Suspense fallback={<div className="scene loading">Loading 3D…</div>}><Scene3D /></Suspense>
        </section>
        <InputsPanel />
        <ResultsPanel />
      </main>
    </div>
  )
}
