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
  { id: '3d', label: '3D' },
  { id: 'split', label: 'Split' },
]

export function App() {
  const { view, demo, loadDemo, set } = useStore()
  return (
    <div className="app">
      <header>
        <h1>ย.9 Plot Feasibility <span>Bangkok · condo and office</span></h1>
        <nav aria-label="Demo plots">
          {DEMOS.map((d) => (
            <button key={d.id} aria-pressed={demo === d.id} onClick={() => loadDemo(d.id)}>{d.label}</button>
          ))}
        </nav>
        <p>Early feasibility only. Not legal advice.</p>
      </header>
      <p className="small-screen">This tool is made for a laptop screen.</p>
      <main>
        <InputsPanel />
        <section className={`views view-${view}`}>
          <div className="view-switch" role="group" aria-label="View">
            {VIEWS.map((v) => (
              <button key={v.id} aria-pressed={view === v.id} onClick={() => set({ view: v.id })}>{v.label}</button>
            ))}
          </div>
          <Suspense fallback={<div className="map loading">Loading the map…</div>}><PlotMap /></Suspense>
          <Suspense fallback={<div className="scene loading">Loading 3D…</div>}><Scene3D /></Suspense>
        </section>
        <ResultsPanel />
      </main>
    </div>
  )
}
