/** Place search in Bangkok. Photon is a free service with OpenStreetMap data. It gets the typed text only. */
import type { LngLat } from '../rules/types'

const PHOTON = 'https://photon.komoot.io/api/'
/** Same limits as the map. */
const BOX = '100.3,13.5,100.95,13.97'

export type Place = { name: string; detail: string; at: LngLat }

type Feature = { geometry: { coordinates: LngLat }; properties: Partial<Record<'name' | 'street' | 'housenumber' | 'locality' | 'district' | 'postcode', string>> }

export async function findPlaces(text: string): Promise<Place[]> {
  const query = new URLSearchParams({ q: text, limit: '5', lang: 'en', bbox: BOX })
  const response = await fetch(`${PHOTON}?${query}`, { signal: AbortSignal.timeout(10_000) })
  if (!response.ok) throw new Error(`${response.status}`)
  const { features } = (await response.json()) as { features: Feature[] }
  const seen = new Set<string>()
  return features.flatMap(({ geometry, properties: p }) => {
    const name = p.name ?? [p.housenumber, p.street].filter(Boolean).join(' ')
    const detail = [p.street, p.locality, p.district].filter((x) => x && x !== name).slice(0, 2).join(', ')
    const key = `${name}|${detail}`
    if (!name || seen.has(key)) return []
    seen.add(key)
    return [{ name, detail, at: geometry.coordinates }]
  })
}
