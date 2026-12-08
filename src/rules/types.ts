export type Pt = { x: number; y: number }
export type LngLat = [number, number]
export type Ring = Pt[]
/** One connected floor piece: outer ring plus holes. */
export type Poly = { outer: Ring; holes: Ring[] }

export type BuildingType = 'condo' | 'office'

/** guess: the map road class, if the tool guessed this edge and the user did not change it. */
export type RoadEdge = { edge: number; width: number; guess?: string }

export type Assumptions = {
  condoFloor: number
  officeFloor: number
  parkingFloor: number
  parkingSpaceArea: number
  minWidth: number
}

export type SolveInput = {
  /** Plot ring in local metres, not closed. Edge i joins vertex i and i+1. */
  plot: Ring
  roads: RoadEdge[]
  type: BuildingType
  bigUnits: boolean
  station: boolean
  assumptions: Assumptions
}

export type Floor = {
  index: number
  bottom: number
  top: number
  parking: boolean
  polys: Poly[]
  area: number
}

export type Check = {
  id: string
  label: string
  required: string
  actual: string
  /** null = information only */
  pass: boolean | null
  clause: string
}

export type DesignId = 'max' | 'open' | 'tower'

export type Design = {
  id: DesignId
  name: string
  floors: Floor[]
  large: boolean
  gfa: number
  usable: number
  height: number
  footprint: number
  openSpace: number
  spaces: number
  checks: Check[]
  passes: boolean
  /** Why the tool could not make this design. */
  reason?: string
}

export type EnvelopeCase = { large: boolean; floors: Floor[] }

export type Rule = { label: string; value: string; clause: string; assumption?: boolean }

export type SolveResult =
  | { ok: false; reason: string }
  | {
      ok: true
      plotArea: number
      envelopes: { low: EnvelopeCase; large: EnvelopeCase | null }
      designs: Design[]
      limit: string
      rules: Rule[]
      notices: string[]
      ms: number
    }
