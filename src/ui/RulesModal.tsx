/** The rules of zone ย.9, with the values for the current plot. Opens from "Rules" in the header. */
import { useEffect, useRef } from 'react'
import { useSolved } from '../app/solver'
import { useStore } from '../app/store'
import { roadSetback } from '../rules/limits'
import { LARGE, OPEN_SPACE_SHARE, PARKING, YOR9 } from '../rules/yor9'
import { area, metres } from './format'

/** whyInLaw: true if the legal text itself states the reason. Otherwise the reason is our explanation. */
type Card = { title: string; rule: string; plot?: string; why: string; whyInLaw: boolean; clause: string }

function useRuleCards(): { cards: Card[]; assumptions: { label: string; value: string }[]; hasPlot: boolean } {
  const { result, zone, roads: solvedRoads } = useSolved()
  const { type, bigUnits } = useStore()
  const solved = result?.ok ? result : null
  const roads = solved ? solvedRoads : []
  const d = solved ? solved.designs[0] : null
  const share = OPEN_SPACE_SHARE[type]
  const widest = roads.length ? Math.max(...roads.map((r) => r.width)) : null
  const main = roads.length ? roads.reduce((a, b) => (b.width > a.width ? b : a)) : null
  const parkingRule =
    type === 'office'
      ? `Office: 1 space per ${PARKING.officePerArea} m² of office area, from ${PARKING.officeMinArea} m² of office area.`
      : bigUnits
        ? `Condo with units of ${PARKING.condoBigUnit} m² or more: 1 space per unit.`
        : `Condo with units under ${PARKING.condoBigUnit} m²: no space per unit.`

  const cards: Card[] = [
    {
      title: 'Total floor area',
      rule: `The total floor area of all buildings can be up to ${YOR9.far} times the plot area (FAR ${YOR9.far}).`,
      plot: solved ? `${zone?.status === 'inside' ? zone.name : 'ย.9'}: ${area(solved.plotArea)} × ${YOR9.far} = ${area(solved.plotArea * YOR9.far)} at most.` : undefined,
      why: 'The plan makes ย.9 very dense housing for the inner city, in the service area of mass transit.',
      whyInLaw: true,
      clause: '2013 Bangkok plan, cl. 16',
    },
    {
      title: 'Road width and building size',
      rule: `A building of ${LARGE.height} m or more, or ${area(LARGE.area)} or more, needs ${LARGE.frontage} m of plot along a road at least ${LARGE.road} m wide (${LARGE.bigRoad} m over ${area(LARGE.bigArea)}), a ${LARGE.access} m access and a 6 m fire road around it.`,
      plot: widest !== null
        ? widest >= LARGE.road
          ? `Your widest road is ${widest} m. A tall building is allowed. It then needs ${LARGE.setback} m clear on every side.`
          : `Your widest road is ${widest} m. The building must stay under ${LARGE.height} m and ${area(LARGE.area)}.`
        : undefined,
      why: 'Fire trucks must be able to drive in and around the building.',
      whyInLaw: true,
      clause: 'Ministerial Regulation 33, cl. 1–4',
    },
    {
      title: 'Setbacks',
      rule: 'Along a road under 10 m: 6 m from the road centre line. 10–20 m: one tenth of the width. Over 20 m: 2 m. Side and rear edges with windows: 2 m for floors 1–2 and 3 m higher up. A tall or large building: 6 m all round.',
      plot: roads.length ? roads.map((r, i) => `Road ${i + 1} (${r.width} m): ${metres(roadSetback(r.width))} from the edge.`).join(' ') : undefined,
      why: 'Light and air between buildings, and a fire break.',
      whyInLaw: false,
      clause: 'BMA building ordinance cl. 50, 54; MR33 cl. 4',
    },
    {
      title: 'Height from the road',
      rule: 'Each point of the building can be at most twice as high as its distance to the far side of the nearest road.',
      plot: main
        ? `On the ${main.width} m road, a wall at the ${metres(roadSetback(main.width))} setback can be up to ${metres(2 * (main.width + roadSetback(main.width)))} high. Higher floors step back.`
        : undefined,
      why: 'Sunlight reaches the street, and narrow streets do not become dark canyons.',
      whyInLaw: false,
      clause: 'BMA building ordinance cl. 49; MR55 cl. 44',
    },
    {
      title: 'Open space',
      rule: `At least ${Math.round(share * 100)}% of the plot and of the largest floor stays open, and at least 4.5% of the total floor area. At least half of the open space must be ground that lets water through, for planting.`,
      plot: solved ? `At least ${area(solved.plotArea * share)} open${d?.passes ? `. The biggest design has ${area(d.openSpace)}.` : '.'}` : undefined,
      why: 'The plan asks for ground that lets water through, for planting.',
      whyInLaw: true,
      clause: 'BMA cl. 52; MR55 cl. 33; MR33 cl. 6; 2013 plan cl. 16',
    },
    {
      title: 'Parking',
      rule: `${parkingRule} A large building needs at least 1 space per ${PARKING.largePerArea} m². The larger number applies. Parking floors count in the floor area and height.`,
      plot: d?.passes ? `The biggest design needs ${d.spaces} spaces.` : undefined,
      why: 'Cars park on the plot, not on the street.',
      whyInLaw: false,
      clause: 'BMA building ordinance cl. 83–86',
    },
  ]
  if (type === 'office')
    cards.push({
      title: 'Large offices',
      rule: 'An office of more than 10,000 m² needs a road of 16 m or more, or a mass transit station within 500 m.',
      plot: widest !== null ? `Your widest road is ${widest} m.` : undefined,
      why: 'The plan limits large offices to places with good access.',
      whyInLaw: false,
      clause: '2013 Bangkok plan, cl. 16(10)',
    })

  const assumptions = solved ? solved.rules.filter((r) => r.assumption).map((r) => ({ label: r.label, value: r.value })) : []
  return { cards, assumptions, hasPlot: Boolean(solved) }
}

export function RulesModal() {
  const { rulesOpen, set, type } = useStore()
  const { cards, assumptions, hasPlot } = useRuleCards()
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
          <h2 id="rules-title">Rules for a {type === 'condo' ? 'condo' : 'office'} in zone ย.9</h2>
          <button ref={close} className="ghost" onClick={() => set({ rulesOpen: false })} aria-label="Close">✕</button>
        </div>
        {!hasPlot && <p className="hint">Draw a plot and mark a road to see the values for your plot.</p>}
        <ol className="rule-cards">
          {cards.map((c) => (
            <li key={c.title}>
              <h3>{c.title}</h3>
              <p>{c.rule}</p>
              {c.plot && <p className="rule-plot"><strong>Your plot:</strong> {c.plot}</p>}
              <p className="rule-why"><strong>{c.whyInLaw ? 'Why (stated in the law):' : 'Why (our explanation, not in the law):'}</strong> {c.why}</p>
              <p className="clause">{c.clause}</p>
            </li>
          ))}
        </ol>
        {assumptions.length > 0 && (
          <details className="rule-assumptions">
            <summary>Assumptions that are not law</summary>
            <ul>{assumptions.map((a) => <li key={a.label}><strong>{a.label}:</strong> {a.value}</li>)}</ul>
          </details>
        )}
        <p className="clause modal-foot">
          Figures checked on 8 Dec 2026 against copies of the legal texts from the Association of Siamese Architects. Not covered: FAR bonus, water-body setbacks, corner splays, area height controls, environmental assessment. Not legal advice.
        </p>
      </section>
    </div>
  )
}
