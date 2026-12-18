import { envelope } from '../geometry/envelope'
import { floorShape, makeSite } from '../geometry/floorPolygon'
import { pathsArea } from '../geometry/clip'
import { outlineProblem, ringArea } from '../geometry/measure'
import { roadSetback } from '../rules/limits'
import { LARGE, MIN_PLATE, OPEN_DESIGN_SHARE, OPEN_SPACE_SHARE, PLANTING, TOWER_PLATE_SHARE, WIDE_ROAD, YOR9 } from '../rules/yor9'
import type { Design, Rule, SolveInput, SolveResult } from '../rules/types'
import { frontage } from './check'
import { bestDesign, floorsText, largeAllowed, makeShapeCache, summarise } from './generate'

const m2 = (v: number) => `${Math.round(v).toLocaleString('en-US')} m²`

function limitSentence(input: SolveInput, plotArea: number, max: Design): string {
  if (!max.passes) return max.reason ?? 'No design passes on this plot.'
  const road = Math.max(...input.roads.map((r) => r.width))
  if (!largeAllowed(input)) {
    const why = road < LARGE.road
      ? `The widest road is ${road} m. Under ${LARGE.road} m`
      : `The frontage on a road of ${LARGE.road} m or wider is less than ${LARGE.frontage} m, so`
    return `${why}, the building must stay below ${LARGE.height} m and ${m2(LARGE.area)}.`
  }
  if (max.gfa >= 0.98 * YOR9.far * plotArea) return `The floor area ratio of ${YOR9.far}:1 limits this plot.`
  const officeOk = input.station || road >= YOR9.officeRoadWidth
  if (input.type === 'office' && !officeOk && max.gfa >= 0.98 * YOR9.officeAreaLimit)
    return `An office over ${m2(YOR9.officeAreaLimit)} needs a ${YOR9.officeRoadWidth} m road or a station within ${YOR9.stationDistance} m.`
  if (frontage(input, LARGE.bigRoad) < LARGE.frontage && max.gfa >= 0.98 * LARGE.bigArea)
    return `Over ${m2(LARGE.bigArea)} needs a road ${LARGE.bigRoad} m wide.`
  return `Setbacks, open space and parking limit this plot before the ${YOR9.far}:1 floor area ratio.`
}

function rulesFor(input: SolveInput, plotArea: number): Rule[] {
  const share = OPEN_SPACE_SHARE[input.type] * 100
  const a = input.assumptions
  const rules: Rule[] = [
    { label: 'Maximum floor area (FAR 7)', value: m2(YOR9.far * plotArea), clause: '2013 plan cl. 16' },
    { label: 'Open space ratio', value: '4.5% of total floor area', clause: '2013 plan cl. 16' },
    { label: 'Open space', value: `${share}% of the plot and of the largest floor`, clause: 'BMA cl. 52, MR55 cl. 33' },
    { label: 'Ground for planting', value: 'half of the open space that the rules need', clause: '2013 plan cl. 16' },
    ...input.roads.map((r, i) => ({
      label: `Road ${i + 1} (${r.width} m) setback`,
      value: `${roadSetback(r.width).toFixed(1)} m from the boundary`,
      clause: 'BMA cl. 50',
    })),
    { label: 'Height from each road', value: '2 × distance to the far side of the road', clause: 'BMA cl. 49' },
    { label: 'Side and rear setback', value: '2 m for floors 1–2; 3 m from floor 3 or above 9 m', clause: 'BMA cl. 54' },
    { label: 'High-rise or extra-large', value: '23 m or 10,000 m²: 6 m all round, 12 m frontage, 10 m road', clause: 'MR33 cl. 2–4' },
    {
      label: 'Parking',
      value: input.type === 'office'
        ? '1 per 60 m² of office rooms (from 300 m²); large building at least 1 per 120 m²'
        : '1 per unit of 60 m² or larger; large building at least 1 per 120 m²',
      clause: 'BMA cl. 83–85',
    },
    ...(input.type === 'office'
      ? [{ label: 'Office over 10,000 m²', value: '16 m road or station within 500 m', clause: '2013 plan cl. 16(10)' }]
      : []),
    { label: 'Floor height', value: `${input.type === 'condo' ? a.condoFloor : a.officeFloor} m; parking ${a.parkingFloor} m`, clause: 'assumption', assumption: true },
    { label: 'Area for each parking space', value: `${a.parkingSpaceArea} m² with aisles`, clause: 'assumption', assumption: true },
    input.type === 'office'
      ? { label: 'Office rooms as a share of the floor', value: `${a.officeShare}%`, clause: 'assumption', assumption: true }
      : { label: 'Homes as a share of the floor', value: `${a.condoShare}%`, clause: 'assumption', assumption: true },
    { label: 'Ground that can be planted', value: `the plot without the building, a ${PLANTING.way} m car way (large building: ${LARGE.access} m way and ${LARGE.setback} m fire road)`, clause: 'assumption', assumption: true },
    { label: 'Parking area in the space count', value: 'included', clause: 'assumption', assumption: true },
    { label: 'Smallest floor plate in a design', value: `${MIN_PLATE.low} m²; tall building ${MIN_PLATE.large} m²`, clause: 'assumption', assumption: true },
    { label: 'Narrowest part that we build on', value: `${a.minWidth} m`, clause: 'assumption', assumption: true },
    { label: 'Windows', value: 'on all sides', clause: 'assumption', assumption: true },
    { label: 'Road boundary', value: 'on the plot edge, same width along the road', clause: 'assumption', assumption: true },
  ]
  return rules
}

export function solve(input: SolveInput): SolveResult {
  const started = performance.now()
  const problem = outlineProblem(input.plot)
  if (problem) return { ok: false, reason: problem }
  const roads = input.roads.filter((r) => r.edge < input.plot.length)
  if (!roads.length) return { ok: false, reason: 'Click each plot edge that faces a road.' }
  if (roads.some((r) => !(r.width >= 3 && r.width <= 100))) return { ok: false, reason: 'Enter a road width from 3 m to 100 m.' }
  const data = { ...input, roads }

  const a = data.assumptions
  const useHeight = data.type === 'condo' ? a.condoFloor : a.officeFloor
  const site = makeSite(data.plot, roads, a.minWidth)
  const shapeAt = makeShapeCache(site)
  const plotArea = ringArea(data.plot)

  const openFor = (base: Design) => {
    if (!base.passes) return summarise(data, 'open', [], base.reason)
    const plateCap = OPEN_DESIGN_SHARE * base.footprint
    return bestDesign(data, shapeAt, 'open', [{ large: false, plateCap }, { large: true, plateCap }])
  }
  const all = [{ large: false }, { large: true }]
  let max = bestDesign(data, shapeAt, 'max', all)
  const tower = bestDesign(data, shapeAt, 'tower', [{ large: true, plateCap: TOWER_PLATE_SHARE * plotArea, minHeight: LARGE.height }])
  const asMax = (d: Design): Design => ({ ...d, id: 'max', name: max.name })
  const beats = (d: Design) => d.passes && (!max.passes || d.usable > max.usable + 1)
  // Maximum area must never be smaller than another passing design.
  if (beats(tower)) max = asMax(tower)
  let open = openFor(max)
  for (let i = 0; i < 3 && beats(open); i++) {
    max = asMax(open)
    open = openFor(max)
  }

  let limit = limitSentence(data, plotArea, max)
  const own = data.maxFloors ?? null
  if (own !== null && max.passes) {
    // Is the user's own limit the reason for this size? Calculate once without it.
    const free = bestDesign({ ...data, maxFloors: null }, shapeAt, 'max', all)
    if (free.passes && free.floors.length > own && free.usable > max.usable + 1)
      limit = `Your own maximum of ${floorsText(own)} limits this design. It is not a legal limit. Without it: ${m2(free.gfa)} on ${floorsText(free.floors.length)}.`
  }

  const notices: string[] = []
  const whole = pathsArea(floorShape({ ...site, minWidth: 0 }, a.parkingFloor, 1, false))
  const kept = pathsArea(floorShape(site, a.parkingFloor, 1, false))
  if (whole - kept > 0.03 * plotArea) notices.push(`Parts narrower than ${a.minWidth} m are not used (${m2(whole - kept)}).`)
  if (roads.length > 1) notices.push('Each marked road applies its limits. The tool does not use the corner height allowance.')
  if (roads.some((r) => r.width >= WIDE_ROAD)) notices.push('The special rule for roads 80 m or wider is not applied.')

  return {
    ok: true,
    plotArea,
    envelopes: {
      low: envelope(site, useHeight, false),
      large: largeAllowed(data) ? envelope(site, useHeight, true) : null,
    },
    designs: [max, open, tower],
    limit,
    rules: rulesFor(data, plotArea),
    notices,
    ms: performance.now() - started,
  }
}
