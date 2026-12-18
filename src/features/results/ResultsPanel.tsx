import { useMemo, useState } from 'react'
import { useSolved } from '../../state/solver'
import { useStore } from '../../state/store'
import { STEPS } from '../../state/tour/steps'
import { useSurroundings } from '../../state/surroundings'
import { valueOf, type Value } from '../../designs/value'
import type { Conflicts } from '../../site/conflicts'
import type { Design } from '../../rules/types'
import { Panel } from '../../components/Panel'
import { OnThePlot } from '../../components/OnThePlot'
import { area, bahtPerM2, metres, millionBaht, plural } from '../../components/format'
import { Compare, CostNote, SHORT } from './Compare'

type Tab = 'checklist' | 'numbers' | 'compare' | 'floors' | 'rules'
const TABS: { id: Tab; label: string }[] = [
  { id: 'checklist', label: 'Checklist' },
  { id: 'numbers', label: 'Numbers' },
  { id: 'compare', label: 'Compare' },
  { id: 'floors', label: 'Floors' },
  { id: 'rules', label: 'Rules' },
]

/** The badge says what the result assumes. A public road across the plot replaces the green badge. */
function badgeOf(checks: number, failed: number, c: Conflicts | null, mapFailed: boolean): { kind: string; text: string } {
  if (failed) return { kind: 'fail', text: `✕ ${failed} of ${checks} rules fail` }
  // Without the map data, the result must not look complete.
  if (!c) return { kind: 'plain', text: `✓ Fits all ${checks} rules. ${mapFailed ? 'Existing buildings not checked' : 'Map check in progress…'}` }
  if (c.publicRoad) return { kind: 'warn', text: `⚠ A ${c.publicRoad.name} crosses the plot` }
  if (c.count) return { kind: 'pass', text: `✓ Fits all ${checks} rules, if ${plural(c.count, 'building')} ${c.count === 1 ? 'is' : 'are'} removed` }
  return { kind: 'pass', text: `✓ Fits all ${checks} rules` }
}

/** The answer: one large number, the facts and a badge. */
function Answer({ d, checks, failed, conflicts, mapFailed, value, office }: { d: Design; checks: number; failed: number; conflicts: Conflicts | null; mapFailed: boolean; value: Value | null; office: boolean }) {
  const badge = badgeOf(checks, failed, conflicts, mapFailed)
  return (
    <div className="answer">
      <div className="answer-row">
        <p className="key">{area(d.gfa)}</p>
        <span className={`badge ${badge.kind}`}>{badge.text}</span>
      </div>
      <p className="facts">
        {d.floors.length} floors · {metres(d.height)}
        {d.spaces ? ` · ${d.spaces} parking` : ''}
      </p>
      {value && (
        <p className="facts soft">
          {office ? 'Lettable' : 'Saleable'} about {area(value.net)}
          {value.cost && <> · <span title="Early estimate, not a quotation. Details, Compare shows what it leaves out.">cost about {millionBaht(value.cost)}</span></>}
        </p>
      )}
      {d.units && (
        <p className="facts soft">
          About {plural(d.units.reduce((s, u) => s + u.count, 0), 'home')}: {d.units.map((u) => `${u.count} × ${u.size} m²`).join(', ')}. An estimate, not a floor plan.
        </p>
      )}
    </div>
  )
}

export function ResultsPanel() {
  const { result, zone, busy, more } = useSolved()
  const { design, plot, set, moveTo, rightOpen, guide, type, bigUnits, mix, assumptions, rates } = useStore()
  const conflicts = useSurroundings((s) => s.conflicts)
  const mapFailed = useSurroundings((s) => s.status === 'failed')
  const values = useMemo(
    () => (result?.ok ? result.designs.map((d) => valueOf({ type, bigUnits, mix, assumptions }, d, rates)) : []),
    [result, type, bigUnits, mix, assumptions, rates],
  )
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
      {plot && zone?.status === 'inside' && <OnThePlot />}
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
  const value = values[result.designs.indexOf(selected)]
  const decided = selected.checks.filter((c) => c.pass !== null)
  const failed = decided.filter((c) => c.pass === false)
  const parkingFloors = selected.floors.filter((f) => f.parking).length

  return (
    <Panel tour="results" side="right" title="What you can build" open={rightOpen} onToggle={toggle}>
      <div className={busy ? 'stale' : ''}>
        {selected.passes ? (
          <Answer d={selected} checks={decided.length} failed={failed.length} conflicts={conflicts} mapFailed={mapFailed} value={value} office={type === 'office'} />
        ) : (
          <p className="notice fail-note"><strong>This design does not fit.</strong> {selected.reason}</p>
        )}

        <OnThePlot />

        <p className="limit"><strong>Why this size:</strong> {result.limit}</p>
        {more && more.length > 0 && (
          <div className="more-area">
            <strong>What would let you build more</strong>
            <ul>
              {more.map((m) => (
                <li key={m.id}>{m.change}: {area(m.gfa)} on {plural(m.floors, 'floor')} (+{area(m.gain)}).{m.tower ? ' A tower becomes possible.' : ''}</li>
              ))}
            </ul>
            <p className="hint small">A road width is a fact to check, not a choice. Measure the road, or ask the district office.</p>
          </div>
        )}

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
            <>
            <dl className="numbers">
              <div><dt>Total floor area</dt><dd>{area(selected.gfa)}</dd></div>
              <div><dt>Height</dt><dd>{metres(selected.height)} · {selected.floors.length} floors</dd></div>
              <div><dt>Usable area</dt><dd>{area(selected.usable)}</dd></div>
              <div><dt>{type === 'office' ? 'Lettable area' : 'Saleable area'}</dt><dd>{value ? area(value.net) : '–'}</dd></div>
              <div><dt>First cost</dt><dd>{value?.cost ? millionBaht(value.cost) : '–'}</dd></div>
              <div><dt>Cost per m² of it</dt><dd>{value?.perNet ? bahtPerM2(value.perNet) : '–'}</dd></div>
              <div><dt>Ground for planting</dt><dd>about {area(selected.plantedArea)}</dd></div>
              <div><dt>Open space</dt><dd>{Math.round((selected.openSpace / result.plotArea) * 100)}% of plot</dd></div>
              <div><dt>Parking</dt><dd>{selected.spaces} cars · {parkingFloors} floor{parkingFloors === 1 ? '' : 's'}</dd></div>
              <div><dt>Plot</dt><dd>{area(result.plotArea)}</dd></div>
            </dl>
            {value?.why ? <p className="hint small">{value.why}</p> : <CostNote own={rates !== null} />}
            </>
          )}

          {tab === 'compare' && <Compare designs={result.designs} values={values} office={type === 'office'} own={rates !== null} />}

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
