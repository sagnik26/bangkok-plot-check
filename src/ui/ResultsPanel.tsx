import { useSolved } from '../app/solver'
import { useStore } from '../app/store'
import type { Design } from '../rules/types'
import { Panel } from './Panel'
import { area, metres } from './format'

const SHORT: Record<string, string> = { max: 'Biggest', open: 'More garden', tower: 'Tower' }

function Numbers({ d, plotArea }: { d: Design; plotArea: number }) {
  const parking = d.floors.filter((f) => f.parking).length
  return (
    <div className="numbers">
      <p className="key">{area(d.gfa)}<span>total floor area</span></p>
      <dl>
        <div><dt>Height</dt><dd>{metres(d.height)} · {d.floors.length} floors</dd></div>
        <div><dt>Usable area</dt><dd>{area(d.usable)}</dd></div>
        <div><dt>Open space</dt><dd>{Math.round((d.openSpace / plotArea) * 100)}% of plot</dd></div>
        <div><dt>Parking</dt><dd>{d.spaces} cars · {parking} floor{parking === 1 ? '' : 's'}</dd></div>
      </dl>
    </div>
  )
}

export function ResultsPanel() {
  const { result, zone, busy } = useSolved()
  const { design, plot, set, moveTo, rightOpen } = useStore()
  const toggle = () => set({ rightOpen: !rightOpen })

  const message = (title: string, text: string, action?: React.ReactNode) => (
    <Panel side="right" title="What you can build" open={rightOpen} onToggle={toggle}>
      <div className="message" role="status">
        <h3>{title}</h3>
        <p>{text}</p>
        {action}
      </div>
    </Panel>
  )

  if (!plot) return message('No plot yet', 'Draw a plot on the map, or click Tour at the top to see an example.')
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

  return (
    <Panel side="right" title="What you can build" open={rightOpen} onToggle={toggle}>
      <div className={busy ? 'stale' : ''}>
        <p className="limit"><strong>Main limit:</strong> {result.limit}</p>
        {zone?.status === 'inside' && /ย\.9-4$/.test(zone.name) && (
          <p className="notice">Official map data shows FAR 6 for ย.9-4. The law says 7. The tool uses 7.</p>
        )}

        <div className="design-tabs" role="tablist" aria-label="Designs">
          {result.designs.map((d) => (
            <button key={d.id} role="tab" aria-selected={design === d.id} onClick={() => set({ design: d.id })} title={d.name}>
              {SHORT[d.id]}
              <small className={d.passes ? 'pass' : 'fail'}>{d.passes ? '✓ fits' : '✕ no'}</small>
            </button>
          ))}
        </div>

        {selected.passes ? (
          <>
            <Numbers d={selected} plotArea={result.plotArea} />
            <p className={`verdict ${failed.length ? 'fail' : 'pass'}`}>
              {failed.length ? `✕ ${failed.length} of ${decided.length} checks fail` : `✓ Passes all ${decided.length} checks`}
            </p>
            <button className="story-btn" onClick={() => set({ story: 0, view: '3d', leftOpen: false })}>
              ▶ Walk through the rules for this plot
            </button>
          </>
        ) : (
          <p className="notice fail-note"><strong>Not possible.</strong> {selected.reason}</p>
        )}

        {selected.checks.length > 0 && (
          <details>
            <summary>Checklist</summary>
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
          </details>
        )}

        {selected.floors.length > 0 && (
          <details>
            <summary>Floors</summary>
            <table className="floors">
              <thead><tr><th>Floor</th><th>Use</th><th>Top</th><th>Area</th></tr></thead>
              <tbody>
                {[...selected.floors].reverse().map((f) => (
                  <tr key={f.index}><td>{f.index}</td><td>{f.parking ? 'Parking' : 'Usable'}</td><td>{metres(f.top)}</td><td>{area(f.area)}</td></tr>
                ))}
              </tbody>
              <tfoot><tr><td colSpan={3}>Total</td><td>{area(selected.floors.reduce((sum, f) => sum + f.area, 0))}</td></tr></tfoot>
            </table>
          </details>
        )}

        <details>
          <summary>Rules that apply</summary>
          <ul className="rules">
            {result.rules.map((r) => (
              <li key={r.label} className={r.assumption ? 'assumption' : ''}>
                <span className="name">{r.label}</span>
                <span>{r.value}</span>
                <span className="clause">{r.clause}</span>
              </li>
            ))}
          </ul>
          <p className="hint small">Not covered: FAR bonus, water-body setbacks, corner splays, area height controls, environmental assessment, corner height allowance, roads 80 m or wider.</p>
          <p className="hint small">Sources: Bangkok Comprehensive Plan 2013, BMA building ordinance 2001, Ministerial Regulations 33 and 55.</p>
        </details>

        {result.notices.map((n) => <p className="notice" key={n}>{n}</p>)}
      </div>
    </Panel>
  )
}
