/** What the map data shows on the plot now, and what the result assumes about it. */
import { retrySurroundings, useSurroundings } from '../state/surroundings'
import { plural } from './format'

export function OnThePlot() {
  const { conflicts: c, status } = useSurroundings()
  if (status === 'failed')
    return (
      <p className="notice warn-note" role="status">
        The map data did not load. The tool could not check for existing buildings and roads on the plot.{' '}
        <button className="link" onClick={retrySurroundings}>Retry</button>
      </p>
    )
  if (!c) return <p className="hint small" role="status">The tool checks the map for existing buildings and roads on the plot…</p>
  const lanes = c.roads.filter((r) => !r.isPublic)
  return (
    <>
      {c.publicRoad && (
        <p className="notice road-note" role="status">
          <strong>A public road crosses this plot.</strong> The map shows {c.roads.filter((r) => r.isPublic).map((r) => `about ${Math.round(r.length)} m of ${r.name}`).join(' and ')} on it.
          The rule checks do not include this road. Check if this land can be used.
        </p>
      )}
      {c.count > 0 && (
        <p className="notice warn-note" role="status">
          <strong>{plural(c.count, 'existing building')} assumed demolished.</strong>
          {c.crossing > 0 && ` ${c.crossing === c.count ? (c.count === 1 ? 'It crosses' : 'All of them cross') : c.crossing === 1 ? '1 of them crosses' : `${c.crossing} of them cross`} the plot line, so the outline may not be a legal plot.`}
        </p>
      )}
      {lanes.length > 0 && (
        <p className="notice warn-note" role="status">
          <strong>A lane crosses this plot</strong> (about {Math.round(lanes.reduce((s, r) => s + r.length, 0))} m of {lanes.map((r) => r.name).join(' and ')}). Check for a right of way.
        </p>
      )}
    </>
  )
}
