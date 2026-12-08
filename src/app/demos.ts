import raw from '../../constants/data/demo-plots.geojson?raw'
import type { LngLat, RoadEdge } from '../rules/types'

export type DemoId = 'a' | 'c'

const features = (JSON.parse(raw) as GeoJSON.FeatureCollection).features

export const DEMOS = (['a', 'c'] as DemoId[]).map((id, i) => {
  const f = features[i]
  const ring = (f.geometry as GeoJSON.Polygon).coordinates[0].slice(0, -1) as LngLat[]
  return {
    id,
    label: id === 'a' ? 'Demo A: Charoen Rat' : 'Demo C: Sutthisan',
    ring,
    roads: f.properties!.roads as RoadEdge[],
  }
})
