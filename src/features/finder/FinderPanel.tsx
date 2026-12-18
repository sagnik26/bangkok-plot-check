import { useEffect, useRef, useState } from 'react'
import { NumberField } from '../../components/NumberField'
import { Panel } from '../../components/Panel'
import { area, plural } from '../../components/format'
import { MAX_SIZE, MIN_SIZE, NEAR_RADIUS, UNIT_M2, type Match, type SizeUnit } from '../../site/finder'
import { findPlaces, type Place } from '../../site/places'
import { useFinder } from '../../state/finder'
import { useStore } from '../../state/store'

const UNITS: { id: SizeUnit; label: string; name: string; step: number }[] = [
  { id: 'm2', label: 'm²', name: 'm²', step: 10 },
  { id: 'sqft', label: 'sq ft', name: 'square feet', step: 100 },
  { id: 'wah', label: 'sq wah', name: 'square wah', step: 5 },
]
/** The typical widths of the road classes in roadGuess.ts. */
const ROADS = [
  { min: 0, label: 'Any public road' },
  { min: 12, label: 'About 12 m or wider' },
  { min: 16, label: 'About 16 m or wider' },
  { min: 20, label: 'About 20 m or wider' },
]
const distance = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m away` : `${(m / 1000).toFixed(1)} km away`)
const title = (m: Match) => m.road.name ?? m.road.label[0].toUpperCase() + m.road.label.slice(1)

function PlaceSearch() {
  const goTo = useFinder((f) => f.goTo)
  const [text, setText] = useState('')
  const [places, setPlaces] = useState<Place[]>([])
  const [status, setStatus] = useState<'idle' | 'searching' | 'done' | 'failed'>('idle')
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const query = text.trim()
    if (!query || status === 'searching') return
    setStatus('searching')
    setPlaces([])
    try {
      const found = await findPlaces(query)
      setPlaces(found)
      setStatus('done')
      if (found.length) goTo(found[0].at)
    } catch {
      setStatus('failed')
    }
  }
  return (
    <section className="step">
      <h3><span className="step-title">Go to a place</span></h3>
      <form className="place-search" role="search" onSubmit={(e) => void submit(e)}>
        <input type="search" enterKeyHint="search" maxLength={100} value={text} onChange={(e) => setText(e.target.value)} aria-label="Street, station or area in Bangkok" placeholder="Street, station or area" />
        <button disabled={!text.trim() || status === 'searching'}>{status === 'searching' ? '…' : 'Go'}</button>
      </form>
      <div role="status">
        {status === 'done' && !places.length && <p className="hint">No place with this name in Bangkok. Try a street or a station name.</p>}
        {status === 'failed' && <p className="hint warn-text">The place search did not answer. Try again, or move the map.</p>}
      </div>
      {places.length > 0 && (
        <ul className="places">
          {places.map((p) => (
            <li key={`${p.name}${p.at}`}>
              <button onClick={() => goTo(p.at)}><strong>{p.name}</strong>{p.detail && <span>{p.detail}</span>}</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Matches() {
  const { matches, more, chosen, choose, take, asked } = useFinder()
  const hasPlot = useStore((s) => s.plot !== null)
  const top = useRef<HTMLDivElement>(null), list = useRef<HTMLOListElement>(null)
  // The form fills the panel on a phone, so move to the answer.
  useEffect(() => {
    // No short form: some browsers return a promise here, and React would call it as a function.
    top.current?.scrollIntoView({ block: 'start' })
  }, [matches])
  // A click on a pin shows its line in the list.
  useEffect(() => {
    if (chosen !== null) list.current?.children[chosen]?.scrollIntoView({ block: 'nearest' })
  }, [chosen])
  if (!asked) return null
  if (!matches.length)
    return (
      <div ref={top} className="notice warn-note results-top" role="status">
        <strong>No possible plot of {area(asked.size)}{asked.near ? ` within ${NEAR_RADIUS / 1000} km of the map centre` : ''}.</strong>
        <p>Try a smaller size{asked.minRoad ? ', any public road' : ''}{asked.near ? ', or all ย.9 areas' : ''}. Large open ground is rare in the middle of Bangkok.</p>
      </div>
    )
  return (
    <div ref={top} className="results-top">
      <p className="summary" role="status">{more ? `First ${matches.length} possible plots` : plural(matches.length, 'possible plot')} of {area(asked.size)}</p>
      <p className="hint small">Not verified. The map data shows no building, road, park or water here. It can be a car park or a garden, and some buildings are missing. The tool does not know the owner, the legal plot lines, or if the land is for sale.</p>
      <ol ref={list} className="matches">
        {matches.map((m, i) => (
          <li key={i}>
            <button className="match" aria-pressed={chosen === i} onClick={() => choose(i)}>
              <b>{i + 1}</b>
              <span><strong>{title(m)}</strong><small>{m.road.name ? `${m.road.label}, ` : ''}about {m.road.width} m wide{m.away !== null ? ` · ${distance(m.away)}` : ''}</small></span>
            </button>
            {chosen === i && (
              <div className="match-use">
                <button className="primary" onClick={take}>Check this plot</button>
                {hasPlot && <p className="hint small">It replaces the plot on the map. You can undo it.</p>}
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}

export function FinderPanel() {
  const { form, setForm, status, search, hide } = useFinder()
  const { type, leftOpen, set, mapCentre } = useStore()
  const unit = UNITS.find((u) => u.id === form.unit)!
  const perUnit = UNIT_M2[form.unit]
  const size = form.amount * perUnit
  const tidy = (v: number, step: number, up: boolean) => (up ? Math.ceil(v / step) : Math.floor(v / step)) * step
  const min = tidy(MIN_SIZE / perUnit, unit.step, true), max = tidy(MAX_SIZE / perUnit, unit.step, false)
  const changeUnit = (next: SizeUnit) => {
    const to = UNITS.find((u) => u.id === next)!
    const low = tidy(MIN_SIZE / UNIT_M2[next], to.step, true), high = tidy(MAX_SIZE / UNIT_M2[next], to.step, false)
    setForm({ unit: next, amount: Math.min(high, Math.max(low, Math.round(size / UNIT_M2[next] / to.step) * to.step)) })
  }
  return (
    <Panel side="left" title="Find a plot" open={leftOpen} onToggle={() => set({ leftOpen: !leftOpen })}>
      <button className="link finder-back" onClick={hide}>‹ Back to your plot</button>
      <PlaceSearch />
      <section className="step">
        <h3><span className="step-title">What do you need?</span></h3>
        <p className="field-title">Building</p>
        <div className="segmented" role="group" aria-label="Building type">
          <button aria-pressed={type === 'condo'} onClick={() => set({ type: 'condo' })}>Homes (condo)</button>
          <button aria-pressed={type === 'office'} onClick={() => set({ type: 'office' })}>Office</button>
        </div>
        <p className="field-title">Size unit</p>
        <div className="segmented three" role="group" aria-label="Size unit">
          {UNITS.map((u) => <button key={u.id} aria-pressed={form.unit === u.id} aria-label={u.name} onClick={() => changeUnit(u.id)}>{u.label}</button>)}
        </div>
        <NumberField label="Plot size" value={form.amount} min={min} max={max} step={unit.step} unit={unit.label} onChange={(amount) => setForm({ amount })} />
        {form.unit !== 'm2' && <p className="hint small">= {area(size)}</p>}
        <label className="field">
          <span>Road</span>
          <select value={form.minRoad} onChange={(e) => setForm({ minRoad: Number(e.target.value) })}>
            {ROADS.map((r) => <option key={r.min} value={r.min}>{r.label}</option>)}
          </select>
        </label>
        <p className="field-title">Where</p>
        <div className="segmented" role="group" aria-label="Where to search">
          <button aria-pressed={!form.near} onClick={() => setForm({ near: false })}>All ย.9 areas</button>
          <button aria-pressed={form.near} onClick={() => setForm({ near: true })} title={`Within ${NEAR_RADIUS / 1000} km of the middle of the map`}>Near map centre</button>
        </div>
        <button className="primary find-btn" disabled={status === 'searching'} onClick={() => search({ near: form.near ? mapCentre : null, size, minRoad: form.minRoad })}>
          {status === 'searching' ? 'Searching…' : 'Find plots'}
        </button>
      </section>
      <section className="step">
        {status === 'failed' && <p className="hint warn-text" role="status">The search data did not load. Check the connection, then search again.</p>}
        {status === 'done' && <Matches />}
        <p className="hint small credit">Data: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> and <a href="https://docs.overturemaps.org/attribution/" target="_blank" rel="noreferrer">Overture Maps</a> (Google and Microsoft buildings), December 2026. Place search: <a href="https://photon.komoot.io/" target="_blank" rel="noreferrer">Photon</a>.</p>
      </section>
    </Panel>
  )
}
