import { useState } from 'react'
import { useSolved } from '../app/solver'
import { useStore } from '../app/store'
import type { Design } from '../rules/types'
import { area, metres } from './format'

function Numbers({ d, plotArea }: { d: Design; plotArea: number }) {
  const parking = d.floors.filter((f) => f.parking).length
  return (
    <div className="numbers">
      <p className="key">{area(d.gfa)}<span>total floor area · FAR {(d.gfa / plotArea).toFixed(2)}</span></p>
      <dl>
        <div><dt>Usable (without parking)</dt><dd>{area(d.usable)}</dd></div>
        <div><dt>Floors</dt><dd>{d.floors.length} ({parking} parking)</dd></div>
        <div><dt>Height</dt><dd>{metres(d.height)}</dd></div>
        <div><dt>Largest floor</dt><dd>{area(d.footprint)}</dd></div>
        <div><dt>Open space</dt><dd>{area(d.openSpace)} ({Math.round((d.openSpace / plotArea) * 100)}%)</dd></div>
        <div><dt>Parking spaces</dt><dd>{d.spaces}</dd></div>
      </dl>
    </div>
  )
}

export function ResultsPanel() {
  const { result, zone, busy } = useSolved()
  const { design, plot, set, moveTo } = useStore()
  const [tab, setTab] = useState<'checks' | 'rules' | 'floors'>('checks')

  const message = (title: string, text: string, action?: React.ReactNode) => (
    <aside className="results" aria-label="Results">
      <div className="message" role="status">
        <h2>{title}</h2>
        <p>{text}</p>
        {action}
      </div>
    </aside>
  )

  if (!plot) return message('No plot yet', 'Draw a plot in a brown ย.9 area, or open a demo plot.')
  if (zone?.status === 'outside')
    return message('Outside ย.9', 'This tool covers zone ย.9 only, so it shows no results here.',
      <button className="primary" onClick={() => moveTo([zone.nearest, zone.nearest])}>Go to the nearest ย.9 area</button>)
  if (zone?.status === 'partial')
    return message('The plot crosses the zone boundary', `A part of this plot is outside ${zone.name}. The tool shows results only for a plot that is fully inside ย.9.`)
  if (!result) return message('Calculating…', 'The tool is calculating the allowed space and the designs.')
  if (!result.ok) return message('No result yet', result.reason)

  const selected = result.designs.find((d) => d.id === design)!
  const failed = selected.checks.filter((c) => c.pass === false).length
  const passing = result.designs.filter((d) => d.passes).length

  return (
    <aside className={`results ${busy ? 'stale' : ''}`} aria-label="Results">
      <div className="limit"><strong>What limits this plot</strong><p>{result.limit}</p></div>
      {zone?.status === 'inside' && /ย\.9-4$/.test(zone.name) && (
        <p className="notice">Official map data shows FAR 6 for ย.9-4. The legal text says 7. This tool uses 7. Confirm with the city.</p>
      )}
      {passing < 2 && <p className="notice">Fewer than two designs pass on this plot. Open each card to see the rule that prevents it.</p>}

      <div className="cards" role="group" aria-label="Designs">
        {result.designs.map((d) => (
          <button key={d.id} aria-pressed={design === d.id} className={d.passes ? '' : 'failed'} onClick={() => set({ design: d.id })}>
            <span>{d.name}</span>
            <b>{d.passes ? area(d.gfa) : 'Not possible'}</b>
            <small className={d.passes ? 'pass' : 'fail'}>{d.passes ? '✓ Passes' : '✕ Fails'}</small>
          </button>
        ))}
      </div>

      {!selected.passes && <p className="notice fail-note">{selected.reason}</p>}
      {selected.passes && <Numbers d={selected} plotArea={result.plotArea} />}

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'checks'} onClick={() => setTab('checks')}>Checklist{failed ? ` (${failed} fail)` : ''}</button>
        <button role="tab" aria-selected={tab === 'floors'} onClick={() => setTab('floors')}>Floors</button>
        <button role="tab" aria-selected={tab === 'rules'} onClick={() => setTab('rules')}>Rules</button>
      </div>

      {tab === 'checks' && (
        <ul className="checks">
          {selected.checks.map((c) => (
            <li key={c.id} className={c.pass === null ? 'info' : c.pass ? 'pass' : 'fail'}>
              <span className="state">{c.pass === null ? 'ⓘ Note' : c.pass ? '✓ Pass' : '✕ Fail'}</span>
              <span className="name">{c.label}</span>
              <span className="values">Required: {c.required}<br />Design: {c.actual}</span>
              <span className="clause">{c.clause}</span>
            </li>
          ))}
          {!selected.checks.length && <li className="info"><span className="name">There is no design to check.</span></li>}
        </ul>
      )}

      {tab === 'floors' && (
        <table className="floors">
          <thead><tr><th>Floor</th><th>Use</th><th>Top</th><th>Area</th></tr></thead>
          <tbody>
            {[...selected.floors].reverse().map((f) => (
              <tr key={f.index}><td>{f.index}</td><td>{f.parking ? 'Parking' : 'Usable'}</td><td>{metres(f.top)}</td><td>{area(f.area)}</td></tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan={3}>Total</td><td>{area(selected.floors.reduce((sum, f) => sum + f.area, 0))}</td></tr></tfoot>
        </table>
      )}

      {tab === 'rules' && (
        <div className="rules">
          <ul>
            {result.rules.map((r) => (
              <li key={r.label} className={r.assumption ? 'assumption' : ''}>
                <span className="name">{r.label}</span>
                <span>{r.value}</span>
                <span className="clause">{r.clause}</span>
              </li>
            ))}
          </ul>
          <h3>Not covered</h3>
          <p>FAR bonus, water-body setbacks, corner splays, area height controls, environmental assessment, the corner height allowance and the rule for roads 80 m or wider.</p>
          <p>Sources: Bangkok Comprehensive Plan 2013, BMA building ordinance 2001, Ministerial Regulations 33 and 55.</p>
        </div>
      )}

      {result.notices.map((n) => <p className="notice" key={n}>{n}</p>)}
    </aside>
  )
}
