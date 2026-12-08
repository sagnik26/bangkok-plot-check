import { lazy, Suspense, useEffect } from 'react'
import { InputsPanel } from '../ui/InputsPanel'
import { ResultsPanel } from '../ui/ResultsPanel'
import { TOUR_KEY } from '../ui/Storyboard'
import { APP_NAME } from './brand'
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
  const { view, loadDemo, set, leftOpen, rightOpen, story, plot, roads } = useStore()

  const startTour = () => {
    if (!plot || !roads.length) loadDemo('a')
    set({ story: 0, view: '3d', leftOpen: false, rightOpen: false })
  }

  // The walkthrough opens by itself on the first visit only.
  useEffect(() => {
    try {
      if (localStorage.getItem(TOUR_KEY)) return
      localStorage.setItem(TOUR_KEY, '1')
    } catch {
      return
    }
    set({ story: 0, view: '3d', leftOpen: false, rightOpen: false })
  }, [set])
  return (
    <div className="app">
      <header>
        <h1>{APP_NAME}</h1>
        <div className="view-switch" role="group" aria-label="View">
          {VIEWS.map((v) => (
            <button key={v.id} aria-pressed={view === v.id} onClick={() => set({ view: v.id })}>{v.label}</button>
          ))}
        </div>
        <button className="tour-btn" onClick={startTour} aria-pressed={story !== null}>▶ Tour</button>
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
