/** Step-by-step story of how the rules shape the building on this plot. */
import { useEffect } from 'react'
import { useSolved } from '../app/solver'
import { useStore } from '../app/store'
import { roadSetback } from '../rules/limits'
import { LARGE, OPEN_SPACE_SHARE, YOR9 } from '../rules/yor9'
import { area, metres } from './format'

/** What the 3D view shows in each step. */
export type StoryLayers = { envelope: boolean; design: boolean }

/** whyInLaw: true if the legal text itself states the reason. Otherwise the reason is our explanation. */
type Scene = { title: string; rule: string; plot: string; why: string; whyInLaw: boolean; clause: string; layers: StoryLayers }

export function useStory(): Scene[] | null {
  const { result, zone } = useSolved()
  const { roads, design, type } = useStore()
  if (!result?.ok || !roads.length) return null
  const d = result.designs.find((x) => x.id === design) ?? result.designs[0]
  const widest = Math.max(...roads.map((r) => r.width))
  const tallOk = widest >= LARGE.road
  const share = OPEN_SPACE_SHARE[type]
  const firstRoad = roads.reduce((a, b) => (b.width > a.width ? b : a))
  const s = roadSetback(firstRoad.width)
  const decided = d.checks.filter((c) => c.pass !== null)
  const passed = decided.filter((c) => c.pass).length
  const parkingFloors = d.floors.filter((f) => f.parking).length

  return [
    {
      title: 'The zone sets how much you can build',
      rule: `Zone ย.9 allows a total floor area of up to ${YOR9.far} times the plot area.`,
      plot: `${zone?.status === 'inside' ? zone.name : 'ย.9'}: ${area(result.plotArea)} × ${YOR9.far} = ${area(result.plotArea * YOR9.far)} at most.`,
      why: 'The plan makes ย.9 very dense housing for the inner city, in the service area of mass transit.',
      whyInLaw: true,
      clause: '2013 Bangkok plan, cl. 16',
      layers: { envelope: false, design: false },
    },
    {
      title: 'The road decides how big the building can be',
      rule: `A building of ${LARGE.height} m or more, or ${area(LARGE.area)} or more, needs a road at least ${LARGE.road} m wide and ${LARGE.frontage} m of plot along it.`,
      plot: tallOk
        ? `Your widest road is ${widest} m. A tall building is allowed. It then needs ${LARGE.setback} m clear on every side.`
        : `Your widest road is ${widest} m. The building must stay under ${LARGE.height} m and ${area(LARGE.area)}.`,
      why: 'Fire trucks must be able to drive in and around the building.',
      whyInLaw: true,
      clause: 'Ministerial Regulation 33, cl. 2–4',
      layers: { envelope: false, design: false },
    },
    {
      title: 'Setbacks keep space at the edges',
      rule: 'Along a road, the building stands back by a distance that depends on the road width. Side and rear edges: 2 m for floors 1–2 and 3 m higher up. A tall building: 6 m all round.',
      plot: roads.map((r, i) => `Road ${i + 1} (${r.width} m): ${metres(roadSetback(r.width))} from the edge.`).join(' '),
      why: 'Light and air between buildings and a fire break.',
      whyInLaw: false,
      clause: 'BMA building ordinance cl. 50 and 54; MR33',
      layers: { envelope: true, design: false },
    },
    {
      title: 'The road also limits the height',
      rule: 'Each point of the building can be at most twice as high as its distance to the far side of the road.',
      plot: `On the ${firstRoad.width} m road, a wall at the ${metres(s)} setback can be up to ${metres(2 * (firstRoad.width + s))} high. Higher floors step back. The blue shape is the space that is left.`,
      why: 'Sunlight reaches the street, and narrow streets do not become dark canyons.',
      whyInLaw: false,
      clause: 'BMA building ordinance cl. 49',
      layers: { envelope: true, design: false },
    },
    {
      title: 'Open space and parking',
      rule: `At least ${Math.round(share * 100)}% of the plot and of the largest floor stays open. At least half of the open space must be ground that lets water through, for planting. Parking floors count in the floor area and height.`,
      plot: d.passes
        ? `At least ${area(result.plotArea * share)} open. This design: ${area(d.openSpace)} open, ${d.spaces} parking spaces on ${parkingFloors} floor${parkingFloors === 1 ? '' : 's'}.`
        : `At least ${area(result.plotArea * share)} must stay open.`,
      why: 'The plan asks for ground that lets water through, for planting. Our addition: parking keeps cars off the street.',
      whyInLaw: true,
      clause: 'BMA cl. 52, 83–85; MR55 cl. 33',
      layers: { envelope: true, design: true },
    },
    {
      title: `The result: ${d.name}`,
      rule: d.passes
        ? `${d.floors.length} floors, ${metres(d.height)} high, ${area(d.gfa)} in total. It passes ${passed} of ${decided.length} checks.`
        : `This design is not possible: ${d.reason ?? ''}`,
      plot: `Main limit: ${result.limit}`,
      why: 'The tool tried many floor counts and footprints inside the blue shape, then checked each one again on its own.',
      whyInLaw: false,
      clause: 'Checklist in the right panel',
      layers: { envelope: true, design: true },
    },
  ]
}

export function Storyboard() {
  const { story, set } = useStore()
  const scenes = useStory()

  useEffect(() => {
    if (story === null) return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') set({ story: null })
      if (e.key === 'ArrowRight') set({ story: Math.min(story + 1, (scenes?.length ?? 1) - 1) })
      if (e.key === 'ArrowLeft') set({ story: Math.max(story - 1, 0) })
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [story, scenes?.length, set])

  if (story === null || !scenes) return null
  const i = Math.min(story, scenes.length - 1)
  const s = scenes[i]
  const last = i === scenes.length - 1
  return (
    <section className="story" aria-label="How the rules shape the building" role="dialog">
      <div className="story-head">
        <span>Step {i + 1} of {scenes.length}</span>
        <button className="ghost" onClick={() => set({ story: null })} aria-label="Close">✕</button>
      </div>
      <h3>{s.title}</h3>
      <p className="story-rule">{s.rule}</p>
      <p className="story-plot"><strong>Your plot:</strong> {s.plot}</p>
      {last ? (
        <p className="story-why"><strong>How:</strong> {s.why}</p>
      ) : (
        <p className="story-why"><strong>{s.whyInLaw ? 'Why (stated in the law):' : 'Why (our explanation, not in the law):'}</strong> {s.why}</p>
      )}
      <p className="clause">{s.clause}</p>
      {i === 0 && <p className="clause">Figures checked on 8 Dec 2026 against copies of the legal texts from the Association of Siamese Architects. Not legal advice.</p>}
      <div className="story-nav">
        <button onClick={() => set({ story: i - 1 })} disabled={i === 0}>Back</button>
        <div className="dots" aria-hidden>
          {scenes.map((_, k) => <button key={k} className={k === i ? 'on' : ''} onClick={() => set({ story: k })} tabIndex={-1} />)}
        </div>
        {last ? <button className="primary" onClick={() => set({ story: null })}>Done</button> : <button className="primary" onClick={() => set({ story: i + 1 })}>Next</button>}
      </div>
    </section>
  )
}
