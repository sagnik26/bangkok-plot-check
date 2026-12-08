import { useState } from 'react'
import { useSolved } from '../../state/solver'
import { useStore } from '../../state/store'
import { STEPS } from '../../state/tour/steps'
import type { Design } from '../../rules/types'
import { Panel } from '../../components/Panel'
import { area, metres } from '../../components/format'

const SHORT: Record<string, string> = { max: 'Biggest', open: 'More garden', tower: 'Tower' }

type Tab = 'checklist' | 'numbers' | 'floors' | 'rules'
const TABS: { id: Tab; label: string }[] = [
  { id: 'checklist', label: 'Checklist' },
  { id: 'numbers', label: 'Numbers' },
  { id: 'floors', label: 'Floors' },
  { id: 'rules', label: 'Rules' },
]

/** The answer: one large number, one line of facts and a badge. */
function Answer({ d, checks, failed }: { d: Design; checks: number; failed: number }) {
  return (
    <div className="answer">
      <div className="answer-row">
        <p className="key">{area(d.gfa)}</p>
        <span className={`badge ${failed ? 'fail' : 'pass'}`}>{failed ? `✕ ${failed} of ${checks} rules fail` : `✓ Fits all ${checks} rules`}</span>
      </div>
      <p className="facts">
        {d.floors.length} floors · {metres(d.height)}
        {d.spaces ? ` · ${d.spaces} parking` : ''}
      </p>
    </div>
  )
}

export function ResultsPanel() {
  const { result, zone, busy } = useSolved()
  const { design, plot, set, moveTo, rightOpen, guide } = useStore()
  const toggle = () => set({ rightOpen: !rightOpen })
  const [chosen, setTab] = useState<Tab>('checklist')
  // The tour step about the checklist always shows the checklist.
  const tab: Tab = guide !== null && STEPS[guide]?.id === 'checklist' ? 'checklist' : chosen

  const message = (title: string, text: string, action?: React.ReactNode) => (
    <Panel tour="results" side="right" title="What you can build" open={rightOpen} onToggle={toggle}>
      <div className="message" role="status">
        <h3>{title}</h3>
        <p>{text}</p>
        {action}
      </div>
    </Panel>
  )

  if (!plot) return message('No plot yet', 'Draw a plot on the map. "Tour" at the top right shows the steps.')
  if (zone?.status === 'outside')
    return message('Outside zone ย.9', 'This tool covers the brown ย.9 areas only.',
      <button className="primary" onClick={() => moveTo([zone.nearest, zone.nearest])}>Go to the nearest ย.9 area</button>)
  if (zone?.status === 'partial')
    return message('The plot crosses the zone edge', `Part of the plot is outside ${zone.name}. Keep the whole plot inside the brown area.`)
  if (!result) return message('Calculating…', 'One moment.')
  if (!result.ok) return message('Almost there', result.reason)

  const selected = result.designs.find((d) => d.id === design)!
  const decided = selected.checks.filter((c) => c.pass !== null)
  const failed = decided.filter((c) => c.pass === false)
  const parkingFloors = selected.floors.filter((f) => f.parking).length

  return (
    <Panel tour="results" side="right" title="What you can build" open={rightOpen} onToggle={toggle}>
      <div className={busy ? 'stale' : ''}>
        {selected.passes ? (
          <Answer d={selected} checks={decided.length} failed={failed.length} />
        ) : (
          <p className="notice fail-note"><strong>This design does not fit.</strong> {selected.reason}</p>
        )}

        <p className="limit"><strong>Why this size:</strong> {result.limit}</p>

        <div className="design-chips" role="tablist" aria-label="Designs">
          {result.designs.map((d) => (
            <button key={d.id} role="tab" aria-selected={design === d.id} className={d.passes ? '' : 'off'} onClick={() => set({ design: d.id })}
              title={d.passes ? d.name : `${d.name}: does not fit. ${d.reason ?? ''}`}>
              {SHORT[d.id]} <span aria-hidden>{d.passes ? '✓' : '✕'}</span>
            </button>
          ))}
        </div>

        {zone?.status === 'inside' && /ย\.9-4$/.test(zone.name) && (
          <p className="notice">Official map data shows FAR 6 for ย.9-4. The law says 7. The tool uses 7.</p>
        )}

        <details className="details" data-tour="checklist">
          <summary>Details</summary>
          <div className="detail-tabs" role="tablist" aria-label="Details">
            {TABS.map((t) => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>
            ))}
          </div>

          {tab === 'checklist' && (selected.checks.length ? (
            <ul className="checks">
              {selected.checks.map((c) => (
                <li key={c.id} className={c.pass === null ? 'info' : c.pass ? 'pass' : 'fail'}>
                  <span className="state" aria-label={c.pass === null ? 'Note' : c.pass ? 'Pass' : 'Fail'}>{c.pass === null ? 'ⓘ' : c.pass ? '✓' : '✕'}</span>
                  <span className="name">{c.label}</span>
                  <span className="values">Needs {c.required} · has {c.actual}</span>
                  <span className="clause">{c.clause}</span>
                </li>
              ))}
            </ul>
          ) : <p className="hint">No checklist for this design.</p>)}

          {tab === 'numbers' && (
            <dl className="numbers">
              <div><dt>Total floor area</dt><dd>{area(selected.gfa)}</dd></div>
              <div><dt>Height</dt><dd>{metres(selected.height)} · {selected.floors.length} floors</dd></div>
              <div><dt>Usable area</dt><dd>{area(selected.usable)}</dd></div>
              <div><dt>Open space</dt><dd>{Math.round((selected.openSpace / result.plotArea) * 100)}% of plot</dd></div>
              <div><dt>Parking</dt><dd>{selected.spaces} cars · {parkingFloors} floor{parkingFloors === 1 ? '' : 's'}</dd></div>
              <div><dt>Plot</dt><dd>{area(result.plotArea)}</dd></div>
            </dl>
          )}

          {tab === 'floors' && (selected.floors.length ? (
            <table className="floors">
              <thead><tr><th>Floor</th><th>Use</th><th>Top</th><th>Area</th></tr></thead>
              <tbody>
                {[...selected.floors].reverse().map((f) => (
                  <tr key={f.index}><td>{f.index}</td><td>{f.parking ? 'Parking' : 'Usable'}</td><td>{metres(f.top)}</td><td>{area(f.area)}</td></tr>
                ))}
              </tbody>
              <tfoot><tr><td colSpan={3}>Total</td><td>{area(selected.floors.reduce((sum, f) => sum + f.area, 0))}</td></tr></tfoot>
            </table>
          ) : <p className="hint">This design has no floors.</p>)}

          {tab === 'rules' && (
            <>
              <ul className="rules">
                {result.rules.map((r) => (
                  <li key={r.label} className={r.assumption ? 'assumption' : ''}>
                    <span className="name">{r.label}</span>
                    <span>{r.value}</span>
                    <span className="clause">{r.clause}</span>
                  </li>
                ))}
              </ul>
              {result.notices.map((n) => <p className="notice" key={n}>{n}</p>)}
              <p className="hint small">Not covered: FAR bonus, water-body setbacks, corner splays, area height controls, environmental assessment, corner height allowance, roads 80 m or wider.</p>
              <p className="hint small">Sources: Bangkok Comprehensive Plan 2013, BMA building ordinance 2001, Ministerial Regulations 33 and 55.</p>
            </>
          )}
        </details>
      </div>
    </Panel>
  )
}
