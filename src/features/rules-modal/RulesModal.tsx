/** The rules of zone ย.9 that the tool applies. Opens from "Rules" in the header. */
import { useEffect, useRef } from 'react'
import { useStore } from '../../state/store'
import { LARGE, OPEN_SPACE_SHARE, PARKING, ROAD_SETBACK, SIDE_SETBACK, YOR9 } from '../../rules/yor9'

const n = (v: number) => v.toLocaleString('en-US')
const pct = (v: number) => `${Math.round(v * 100)}%`

const RULES: { rule: string; limit: string; source: string }[] = [
  { rule: 'Floor area ratio', limit: `Total floor area up to ${YOR9.far} × plot area`, source: '2013 Bangkok plan, cl. 16' },
  {
    rule: 'Open space',
    limit: `Condo ${pct(OPEN_SPACE_SHARE.condo)} and office ${pct(OPEN_SPACE_SHARE.office)} of the plot, and at least ${(YOR9.osr * 100).toFixed(1)}% of total floor area. Half of it is planted ground.`,
    source: 'BMA cl. 52; MR55 cl. 33; MR33 cl. 6; 2013 plan cl. 16',
  },
  {
    rule: 'Road setback',
    limit: `Road under ${ROAD_SETBACK.narrowBelow} m: ${ROAD_SETBACK.fromCentreline} m from the centre line. ${ROAD_SETBACK.narrowBelow}–${ROAD_SETBACK.wideAbove} m: 1/10 of the width. Over ${ROAD_SETBACK.wideAbove} m: ${ROAD_SETBACK.wide} m.`,
    source: 'BMA cl. 50',
  },
  {
    rule: 'Side and rear setback',
    limit: `${SIDE_SETBACK.low} m up to floor ${SIDE_SETBACK.lowMaxFloor}, ${SIDE_SETBACK.high} m above (walls with windows)`,
    source: 'BMA cl. 50, 54',
  },
  { rule: 'Height', limit: 'Up to 2 × the distance to the far side of the nearest road', source: 'BMA cl. 49; MR55 cl. 44' },
  {
    rule: `High-rise (${LARGE.height} m+) or large (${n(LARGE.area)} m²+)`,
    limit: `${LARGE.frontage} m along a road of ${LARGE.road} m or more (${LARGE.bigRoad} m over ${n(LARGE.bigArea)} m²), ${LARGE.access} m access, ${LARGE.setback} m clear on every side`,
    source: 'MR33 cl. 1–4',
  },
  {
    rule: 'Parking',
    limit: `Office: 1 per ${PARKING.officePerArea} m² from ${PARKING.officeMinArea} m². Condo: 1 per unit of ${PARKING.condoBigUnit} m² or more. Large building: at least 1 per ${PARKING.largePerArea} m².`,
    source: 'BMA cl. 83–86',
  },
  {
    rule: `Office over ${n(YOR9.officeAreaLimit)} m²`,
    limit: `Road of ${YOR9.officeRoadWidth} m or more, or a rail station within ${YOR9.stationDistance} m`,
    source: '2013 plan, cl. 16(10)',
  },
]

export function RulesModal() {
  const { rulesOpen, set } = useStore()
  const close = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!rulesOpen) return
    close.current?.focus()
    const key = (e: KeyboardEvent) => e.key === 'Escape' && set({ rulesOpen: false })
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [rulesOpen, set])

  if (!rulesOpen) return null
  return (
    <div className="modal-backdrop" onClick={() => set({ rulesOpen: false })}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="rules-title" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2 id="rules-title">Zone ย.9 rules</h2>
          <button ref={close} className="ghost" onClick={() => set({ rulesOpen: false })} aria-label="Close">✕</button>
        </div>
        <table className="rules-table">
          <thead>
            <tr><th>Rule</th><th>Limit</th><th>Source</th></tr>
          </thead>
          <tbody>
            {RULES.map((r) => (
              <tr key={r.rule}><th scope="row">{r.rule}</th><td>{r.limit}</td><td className="clause">{r.source}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="clause modal-foot">MR = Ministerial Regulation. BMA = Bangkok building ordinance. Checked on 8 Dec 2026.</p>
      </section>
    </div>
  )
}
