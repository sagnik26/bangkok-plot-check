import { Map as MapLibre, NavigationControl, ScaleControl, setWorkerUrl, type GeoJSONSource, type MapMouseEvent } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { useEffect, useRef, useState } from 'react'
import { covered, useStacked } from '../../state/layout'
import { useStore } from '../../state/store'
import { makeFrame, toLocal } from '../../geometry/project'
import { dist, ringArea } from '../../geometry/measure'
import type { LngLat } from '../../rules/types'
import { zonesGeoJson } from '../../site/zones'
import { RANGE_RING, SUGGESTED } from '../../state/tour/area'
import { AREA_STEPS, STEPS } from '../../state/tour/steps'
import { DrawGuide, PlotGuide } from '../../components/PlotGuide'

setWorkerUrl(workerUrl)

const STYLE = 'https://tiles.openfreemap.org/styles/positron'
const FONT = ['Noto Sans Regular']

const collection = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features })
const feature = (geometry: GeoJSON.Geometry, properties: Record<string, unknown> = {}): GeoJSON.Feature => ({ type: 'Feature', geometry, properties })
const mid = (a: LngLat, b: LngLat): LngLat => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]

function addLayers(map: MapLibre) {
  const source = (id: string, data: GeoJSON.FeatureCollection = collection([])) => map.addSource(id, { type: 'geojson', data })
  source('zones', zonesGeoJson)
  source('plot')
  source('edges')
  source('corners')
  source('mids')
  source('draw')
  source('suggest')
  source('suggest-range')
  source('suggest-corners')
  map.addLayer({ id: 'zones-fill', type: 'fill', source: 'zones', paint: { 'fill-color': '#8b5e3c', 'fill-opacity': 0.28 } })
  map.addLayer({ id: 'zones-line', type: 'line', source: 'zones', paint: { 'line-color': '#8b5e3c', 'line-width': 1.5 } })
  map.addLayer({ id: 'suggest-range', type: 'line', source: 'suggest-range', paint: { 'line-color': '#15803d', 'line-width': 1.5, 'line-opacity': 0.7, 'line-dasharray': [0.5, 2] } })
  map.addLayer({ id: 'suggest-fill', type: 'fill', source: 'suggest', paint: { 'fill-color': '#22c55e', 'fill-opacity': 0.18 } })
  map.addLayer({ id: 'suggest-line', type: 'line', source: 'suggest', paint: { 'line-color': '#15803d', 'line-width': 2.5, 'line-dasharray': [2, 1.5] } })
  map.addLayer({
    id: 'suggest-label', type: 'symbol', source: 'suggest',
    layout: { 'text-field': 'Draw your plot here', 'text-font': FONT, 'text-size': 13, 'text-allow-overlap': true },
    paint: { 'text-color': '#14532d', 'text-halo-color': '#fff', 'text-halo-width': 2 },
  })
  // A ring that pulses around the next corner to click. The guide animates its size.
  map.addLayer({
    id: 'suggest-pulse', type: 'circle', source: 'suggest-corners', filter: ['==', ['get', 'next'], true],
    paint: { 'circle-radius': 14, 'circle-color': '#15803d', 'circle-opacity': 0.25, 'circle-stroke-color': '#15803d', 'circle-stroke-width': 2, 'circle-stroke-opacity': 0.6 },
  })
  map.addLayer({
    id: 'suggest-corners', type: 'circle', source: 'suggest-corners',
    paint: { 'circle-radius': ['case', ['get', 'next'], 11, 8], 'circle-color': ['case', ['get', 'next'], '#15803d', '#fff'], 'circle-stroke-color': '#15803d', 'circle-stroke-width': 2 },
  })
  map.addLayer({
    id: 'suggest-numbers', type: 'symbol', source: 'suggest-corners',
    layout: { 'text-field': ['get', 'n'], 'text-font': FONT, 'text-size': 12, 'text-allow-overlap': true },
    paint: { 'text-color': ['case', ['get', 'next'], '#fff', '#15803d'] },
  })
  map.addLayer({ id: 'plot-fill', type: 'fill', source: 'plot', paint: { 'fill-color': '#1d4ed8', 'fill-opacity': 0.15 } })
  map.addLayer({
    id: 'edges-line', type: 'line', source: 'edges', layout: { 'line-cap': 'round' },
    paint: { 'line-color': ['case', ['get', 'road'], '#b45309', '#1d4ed8'], 'line-width': ['case', ['get', 'road'], 6, 2.5] },
  })
  map.addLayer({ id: 'edges-hit', type: 'line', source: 'edges', paint: { 'line-color': '#000', 'line-opacity': 0, 'line-width': 18 } })
  map.addLayer({
    id: 'edges-label', type: 'symbol', source: 'edges', minzoom: 15,
    layout: { 'symbol-placement': 'line-center', 'text-field': ['get', 'label'], 'text-font': FONT, 'text-size': 12, 'text-offset': [0, -1.1] },
    paint: { 'text-color': ['case', ['get', 'road'], '#92400e', '#1e3a8a'], 'text-halo-color': '#fff', 'text-halo-width': 2 },
  })
  map.addLayer({ id: 'mids', type: 'circle', source: 'mids', minzoom: 15, paint: { 'circle-radius': 4, 'circle-color': '#fff', 'circle-stroke-color': '#1d4ed8', 'circle-stroke-width': 1, 'circle-opacity': 0.8 } })
  map.addLayer({ id: 'corners', type: 'circle', source: 'corners', paint: { 'circle-radius': 6, 'circle-color': '#fff', 'circle-stroke-color': '#1d4ed8', 'circle-stroke-width': 2.5 } })
  map.addLayer({ id: 'draw-line', type: 'line', source: 'draw', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#1d4ed8', 'line-width': 2, 'line-dasharray': [2, 1.5] } })
  map.addLayer({ id: 'draw-points', type: 'circle', source: 'draw', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': ['case', ['get', 'first'], 8, 5], 'circle-color': '#1d4ed8', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } })
}

function fit(map: MapLibre, points: LngLat[], animate: boolean) {
  const lng = points.map((p) => p[0]), lat = points.map((p) => p[1])
  const s = useStore.getState()
  const side = covered(s.view, s.leftOpen, s.rightOpen, 'map')
  const padding = { top: 70, bottom: 60, left: 60 + side.left, right: 60 + side.right }
  const canvas = map.getCanvas()
  if (padding.left + padding.right > canvas.clientWidth - 80) padding.left = padding.right = 40
  map.fitBounds([[Math.min(...lng), Math.min(...lat)], [Math.max(...lng), Math.max(...lat)]], { padding, maxZoom: 20, animate, duration: 800 })
}

export function PlotMap() {
  const element = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibre | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const hover = useRef<LngLat | null>(null)
  const { plot, roads, drawing, focus, guide } = useStore()
  const view = useStore((x) => x.view), leftOpen = useStore((x) => x.leftOpen), rightOpen = useStore((x) => x.rightOpen)
  const side = covered(view, leftOpen, rightOpen, 'map')
  // A stacked Map + 3D makes the map short. The card then hides its step list to keep the plot visible.
  const stacked = useStacked()
  const short = view === 'split' && stacked

  useEffect(() => {
    const map = new MapLibre({
      container: element.current!,
      style: STYLE,
      center: useStore.getState().focus.points[0],
      zoom: 16,
      minZoom: 10,
      maxBounds: [[100.2, 13.4], [101.0, 14.1]],
      dragRotate: false,
      attributionControl: { compact: true },
    })
    mapRef.current = map
    map.addControl(new NavigationControl({ showCompass: false }), 'bottom-right')
    map.addControl(new ScaleControl({}), 'bottom-left')
    // A resize clears the canvas. Draw again at once, before the browser paints, or a drag of the
    // split bar shows an empty map for one frame at each step (flicker).
    const observer = new ResizeObserver(() => {
      map.resize()
      if (map.isStyleLoaded()) map.redraw()
    })
    observer.observe(element.current!)
    let loaded = false
    map.on('error', () => !loaded && setFailed(true))
    map.on('load', () => {
      loaded = true
      setFailed(false)
      addLayers(map)
      setReady(true)
    })

    let dragging: number | null = null
    // A press on an edge dot adds a corner only when the mouse moves. A plain click marks the road.
    let pending: { edge: number; x: number; y: number } | null = null
    const point = (e: MapMouseEvent): LngLat => [e.lngLat.lng, e.lngLat.lat]
    const hit = (e: MapMouseEvent, layer: string) => (map.getLayer(layer) ? map.queryRenderedFeatures(e.point, { layers: [layer] })[0] : undefined)
    // A corner dot of the guide within 14 px of the pointer, if the guide shows them.
    const guideDot = (e: MapMouseEvent) => {
      if (!map.getLayer('suggest-corners')) return undefined
      const box: [[number, number], [number, number]] = [[e.point.x - 14, e.point.y - 14], [e.point.x + 14, e.point.y + 14]]
      const dot = map.queryRenderedFeatures(box, { layers: ['suggest-corners'] })[0]
      return dot ? { at: (dot.geometry as GeoJSON.Point).coordinates as LngLat, n: Number(dot.properties.n) } : undefined
    }
    // While the guide shows the dots, a click near a dot uses the exact corner of the dot.
    const snapped = (e: MapMouseEvent): LngLat => guideDot(e)?.at ?? point(e)

    map.on('mousedown', (e) => {
      const s = useStore.getState()
      if (s.drawing || e.originalEvent.button !== 0) return
      const corner = hit(e, 'corners')
      const middle = corner ? undefined : hit(e, 'mids')
      if (!corner && !middle) return
      e.preventDefault()
      if (corner) dragging = Number(corner.properties.i)
      else pending = { edge: Number(middle!.properties.edge), x: e.point.x, y: e.point.y }
    })
    let frame = 0
    map.on('mousemove', (e) => {
      const s = useStore.getState()
      if (pending && Math.hypot(e.point.x - pending.x, e.point.y - pending.y) > 4) {
        s.insertCorner(pending.edge, point(e))
        dragging = pending.edge + 1
        pending = null
      }
      if (dragging !== null) {
        const i = dragging, p = point(e)
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(() => useStore.getState().moveCorner(i, p))
        return
      }
      if (s.drawing) {
        const dot = guideDot(e)
        hover.current = dot?.at ?? point(e)
        paintDrawing(map, s.drawing, hover.current)
        map.getCanvas().style.cursor = dot ? 'pointer' : 'crosshair'
        return
      }
      // Before the drawing starts, dot 1 of the guide starts it.
      if (guideDot(e)?.n === 1) return void (map.getCanvas().style.cursor = 'pointer')
      map.getCanvas().style.cursor = hit(e, 'corners') ? 'move' : hit(e, 'mids') || hit(e, 'edges-hit') ? 'pointer' : ''
    })
    const release = () => {
      dragging = null
      setTimeout(() => (pending = null), 0)
    }
    window.addEventListener('mouseup', release)

    map.on('moveend', () => {
      const c = map.getCenter()
      const round = (v: number) => Math.round(v * 1000) / 1000
      const next: LngLat = [round(c.lng), round(c.lat)]
      const now = useStore.getState().mapCentre
      if (next[0] !== now[0] || next[1] !== now[1]) useStore.getState().set({ mapCentre: next })
    })

    map.on('click', (e) => {
      const s = useStore.getState()
      if (s.drawing) {
        const first = s.drawing[0]
        if (first && s.drawing.length >= 3) {
          const a = map.project(first)
          if (Math.hypot(a.x - e.point.x, a.y - e.point.y) < 12) return s.finishDrawing()
        }
        const last = s.drawing.at(-1)
        if (last) {
          const a = map.project(last)
          if (Math.hypot(a.x - e.point.x, a.y - e.point.y) < 4) return
        }
        return s.addPoint(snapped(e))
      }
      // A click on dot 1 of the guide starts the plot at that corner.
      const dot = guideDot(e)
      if (dot?.n === 1) {
        s.startDrawing()
        return useStore.getState().addPoint(dot.at)
      }
      if (hit(e, 'corners')) return
      const edge = hit(e, 'mids') ?? hit(e, 'edges-hit')
      if (edge) s.toggleRoad(Number(edge.properties.edge))
    })
    map.on('dblclick', (e) => {
      if (!useStore.getState().drawing) return
      e.preventDefault()
      useStore.getState().finishDrawing()
    })
    map.on('contextmenu', (e) => {
      const corner = hit(e, 'corners')
      if (corner) useStore.getState().removeCorner(Number(corner.properties.i))
    })

    const key = (e: KeyboardEvent) => {
      const s = useStore.getState()
      if (!s.drawing || (e.target as HTMLElement).tagName === 'INPUT') return
      if (e.key === 'Escape') s.cancelDrawing()
      if (e.key === 'Enter') s.finishDrawing()
      if (e.key === 'Backspace') s.undoPoint()
    }
    window.addEventListener('keydown', key)

    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('mouseup', release)
      observer.disconnect()
      map.remove()
      mapRef.current = null
      setReady(false)
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const set = (id: string, data: GeoJSON.Feature[]) => (map.getSource(id) as GeoJSONSource).setData(collection(data))
    const ring = plot ?? []
    const frame = ring.length ? makeFrame(ring) : null
    const next = (i: number) => ring[(i + 1) % ring.length]
    set('plot', ring.length ? [feature({ type: 'Polygon', coordinates: [[...ring, ring[0]]] })] : [])
    set('edges', ring.map((p, i) => {
      const road = roads.findIndex((r) => r.edge === i)
      const length = dist(toLocal(frame!, p), toLocal(frame!, next(i)))
      const label = road >= 0 ? `Road ${road + 1} · ${roads[road].width} m${roads[road].guess ? ' (guess)' : ''}` : `${length.toFixed(0)} m`
      return feature({ type: 'LineString', coordinates: [p, next(i)] }, { edge: i, road: road >= 0, label })
    }))
    set('corners', drawing ? [] : ring.map((p, i) => feature({ type: 'Point', coordinates: p }, { i })))
    set('mids', drawing || !frame || ringArea(ring.map((p) => toLocal(frame, p))) === 0 ? [] : ring.map((p, i) => feature({ type: 'Point', coordinates: mid(p, next(i)) }, { edge: i })))
    for (const id of ['plot-fill', 'edges-line', 'edges-label']) map.setLayoutProperty(id, 'visibility', drawing ? 'none' : 'visible')
    paintDrawing(map, drawing, hover.current)
    if (drawing) map.doubleClickZoom.disable()
    else {
      hover.current = null
      map.getCanvas().style.cursor = ''
      setTimeout(() => map.doubleClickZoom.enable(), 300)
    }
  }, [ready, plot, roads, drawing])

  useEffect(() => {
    if (mapRef.current && ready) fit(mapRef.current, focus.points, true)
  }, [ready, focus])

  // The guide shows where the user can draw a plot that works.
  const suggest = guide !== null && AREA_STEPS.includes(STEPS[guide]?.id)
  // The next corner to click: 1 to 4, then 1 again to finish.
  const nextCorner = drawing ? drawing.length % SUGGESTED.length : 0
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map?.getSource('suggest')) return
    const put = (id: string, data: GeoJSON.Feature[]) => (map.getSource(id) as GeoJSONSource).setData(collection(suggest ? data : []))
    put('suggest', [feature({ type: 'Polygon', coordinates: [[...SUGGESTED, SUGGESTED[0]]] })])
    put('suggest-range', [feature({ type: 'LineString', coordinates: [...RANGE_RING, RANGE_RING[0]] })])
    put('suggest-corners', SUGGESTED.map((p, i) => feature({ type: 'Point', coordinates: p }, { n: String(i + 1), next: i === nextCorner })))
  }, [ready, suggest, drawing, nextCorner])

  // The ring around the next dot grows and fades, once each 1.4 s, to show where to click.
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !suggest || !map?.getLayer('suggest-pulse')) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    const tick = (time: number) => {
      const t = (time % 1400) / 1400
      map.setPaintProperty('suggest-pulse', 'circle-radius', 11 + 13 * t)
      map.setPaintProperty('suggest-pulse', 'circle-opacity', 0.3 * (1 - t))
      map.setPaintProperty('suggest-pulse', 'circle-stroke-opacity', 0.8 * (1 - t))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [ready, suggest])

  return (
    <div className="map" data-tour="map">
      <div ref={element} className="map-canvas" />
      {failed && <div className="overlay-note">The map did not load. Check the connection, then reload the page.</div>}
      <DrawGuide />
      {!drawing && guide === null && <div className="map-guide" style={{ left: `calc(50% + ${(side.left - side.right) / 2}px)` }}><PlotGuide compact={short} /></div>}
      <div className="zone-key"><i />Zone ย.9: draw your plot inside a brown area</div>
    </div>
  )
}

function paintDrawing(map: MapLibre, drawing: LngLat[] | null, hover: LngLat | null) {
  const source = map.getSource('draw') as GeoJSONSource | undefined
  if (!source) return
  if (!drawing) return void source.setData(collection([]))
  const line = hover && drawing.length ? [...drawing, hover] : drawing
  source.setData(collection([
    ...(line.length > 1 ? [feature({ type: 'LineString', coordinates: line })] : []),
    ...drawing.map((p, i) => feature({ type: 'Point', coordinates: p }, { first: i === 0 })),
  ]))
}
