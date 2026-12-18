/** three.js view. It only draws the calculated result. No rules here. */
import * as THREE from 'three/webgpu'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { gaussianBlur } from 'three/addons/tsl/display/GaussianBlurNode.js'
import { abs, float, length, mix, pass, screenUV, smoothstep, uniform, vec2 } from 'three/tsl'
import type { Floor, Poly, RoadEdge, Ring } from '../../rules/types'
import { buildDesign, buildEnvelope, buildPlanted, buildSite } from './buildMeshes'
import { buildContext, buildRemoved, ownerOf, type ContextData, type PartIndex } from './buildSurroundings'
import { signedArea } from './cityStyle'
import { centroid } from '../../geometry/measure'

export type SceneStats = { backend: string; calls: number; triangles: number; geometries: number }

export async function createScene(host: HTMLElement) {
  const forceWebGL = new URLSearchParams(location.search).get('renderer') === 'webgl2'
  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL })
  await renderer.init()
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setClearColor(0xeee9df)
  // A film-like curve, as in the vgpu modular-city example. The pipeline applies it at the end.
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.15
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  host.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9a948a, 1.8))
  const sun = new THREE.DirectionalLight(0xfff4e2, 1.8)
  sun.position.set(-140, 210, 120)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -240, right: 240, top: 240, bottom: -240, near: 1, far: 700 })
  sun.shadow.bias = -0.0005
  sun.shadow.normalBias = 0.6
  sun.shadow.radius = 3 // soft shadow edges
  scene.add(sun)

  // A narrow lens from further away makes the view look like a model city.
  const LENS = 30
  const camera = new THREE.PerspectiveCamera(LENS, 1, 1, 5000)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.maxPolarAngle = Math.PI / 2 - 0.05
  controls.minDistance = 20
  controls.maxDistance = 1150

  // Tilt-shift: the top and bottom of the view are a little out of focus, plus a soft vignette.
  // ?tiltshift=0 turns it off.
  const pipeline = new THREE.RenderPipeline(renderer)
  const scenePass = pass(scene, camera)
  const sharp = scenePass.getTextureNode('output')
  const blurred = gaussianBlur(sharp, null, 2.5, { resolutionScale: 0.5 })
  const tilt = uniform(new URLSearchParams(location.search).get('tiltshift') === '0' ? 0 : 1)
  const aspect = uniform(1)
  const focus = smoothstep(0.17, 0.62, abs(screenUV.y.sub(0.52))).mul(tilt)
  const vignette = float(1).sub(smoothstep(0.45, 1.1, length(screenUV.sub(0.5).mul(vec2(aspect, 1)))).mul(0.16).mul(tilt))
  pipeline.outputNode = mix(sharp, blurred, focus).mul(vignette)
  // The "Your building" label: an HTML element placed over the roof of the design after each frame.
  let label: HTMLElement | null = null
  let anchor: THREE.Vector3 | null = null
  const projected = new THREE.Vector3()
  const placeLabel = () => {
    if (!label) return
    const show = anchor && groups.design.visible
    if (show) projected.copy(anchor!).project(camera)
    const { clientWidth: w, clientHeight: h } = host
    const x = ((projected.x + 1) / 2) * w, y = ((1 - projected.y) / 2) * h
    const inside = show && projected.z < 1 && x > 0 && x < w && y > 0 && y < h
    label.style.visibility = inside ? 'visible' : 'hidden'
    if (inside) label.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
  }
  const draw = () => {
    pipeline.render()
    placeLabel()
  }

  let queued = false
  const render = () => {
    if (queued) return
    queued = true
    requestAnimationFrame(() => {
      queued = false
      draw()
    })
  }
  controls.addEventListener('change', render)

  const groups = { context: new THREE.Group(), site: new THREE.Group(), planted: new THREE.Group(), removed: new THREE.Group(), envelope: new THREE.Group(), design: new THREE.Group() }
  scene.add(...Object.values(groups))

  const replace = (group: THREE.Group, objects: THREE.Object3D[]) => {
    for (const child of group.children) {
      const mesh = child as THREE.Mesh
      mesh.geometry?.dispose()
      if (child instanceof THREE.InstancedMesh) child.dispose()
    }
    group.clear()
    if (objects.length) group.add(...objects)
    render()
  }

  let size = 60
  let height = 20
  // The panels float over the view: opening or closing one does not move the camera.
  const resetView = () => {
    const span = Math.max(size * 1.5, height * 1.9, 80)
    controls.target.set(0, Math.min(height * 0.35, 60), 0)
    // The narrow lens needs more distance to show the same width. 1.3 shows more of the surroundings, as before the lens change.
    const far = 1.3 * span * (Math.tan((38 * Math.PI) / 360) / Math.tan((LENS * Math.PI) / 360))
    camera.position.set(far * 0.85, far * 0.85, far * 1.15)
    controls.update()
    render()
  }

  const fitCamera = () => {
    const { clientWidth: w, clientHeight: h } = host
    if (!w || !h) return
    renderer.setSize(w, h)
    camera.aspect = w / h
    aspect.value = w / h
    camera.updateProjectionMatrix()
    draw()
  }
  const observer = new ResizeObserver(fitCamera)
  observer.observe(host)

  // Hover: name what is under the pointer.
  const ray = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  let onHover: (tip: { text: string; x: number; y: number } | null) => void = () => {}
  let hoverFrame = 0
  const tipFor = (hit: THREE.Intersection): string | null => {
    const data = hit.object.userData as { tip?: string; floors?: Floor[]; use?: string; parts?: PartIndex }
    // An existing building: its own height, storeys and footprint.
    const index = (hit.object as THREE.Mesh).geometry?.index
    const vertex = hit.faceIndex == null ? -1 : index ? index.getX(hit.faceIndex * 3) : hit.faceIndex * 3
    const owner = data.parts ? ownerOf(data.parts, vertex) : null
    if (owner) {
      const height = owner.guessed ? `about ${Math.round(owner.height)} m (invented)` : `${Math.round(owner.height * 10) / 10} m`
      const storeys = Math.max(1, Math.round(owner.height / 3))
      return `Height ${height} · about ${storeys} storeys · ${Math.round(owner.area).toLocaleString('en-US')} m² footprint`
    }
    if (data.floors) {
      const f = data.floors.find((x) => hit.point.y >= x.bottom - 0.01 && hit.point.y <= x.top + 0.01)
      if (f) return `${data.use}: floor ${f.index}, ${Math.round(f.area).toLocaleString('en-US')} m², top at ${f.top.toFixed(1)} m`
    }
    return data.tip ?? null
  }
  const move = (event: PointerEvent) => {
    if (event.buttons) return onHover(null)
    cancelAnimationFrame(hoverFrame)
    hoverFrame = requestAnimationFrame(() => {
      const r = renderer.domElement.getBoundingClientRect()
      pointer.set(((event.clientX - r.left) / r.width) * 2 - 1, -((event.clientY - r.top) / r.height) * 2 + 1)
      ray.setFromCamera(pointer, camera)
      const targets = [groups.design, groups.planted, groups.site, groups.envelope, groups.removed, groups.context].filter((g) => g.visible)
      const hits = ray.intersectObjects(targets, true).filter((h) => (h.object as THREE.Mesh).isMesh && tipFor(h))
      // The allowed space and the removed buildings are see-through: prefer the building or plot behind them.
      let hit = hits[0]
      const clear = (h: typeof hit) => h.object.parent === groups.envelope || h.object.parent === groups.removed
      if (hit && clear(hit)) hit = hits.find((h) => [groups.design, groups.planted, groups.site].includes(h.object.parent as THREE.Group)) ?? hits.find((h) => h.object.parent === groups.removed) ?? hit
      const text = hit ? tipFor(hit) : null
      onHover(text ? { text, x: event.clientX - r.left, y: event.clientY - r.top } : null)
    })
  }
  renderer.domElement.addEventListener('pointermove', move)
  renderer.domElement.addEventListener('pointerleave', () => {
    cancelAnimationFrame(hoverFrame)
    onHover(null)
  })

  return {
    setSite(ring: Ring | null, roads: RoadEdge[]) {
      size = ring ? Math.max(...ring.map((p) => Math.hypot(p.x, p.y))) * 2 : 160
      replace(groups.site, ring ? buildSite(ring, roads) : [])
    },
    setEnvelope(floors: Floor[] | null) {
      replace(groups.envelope, floors ? buildEnvelope(floors) : [])
    },
    setDesign(floors: Floor[] | null, use?: string, planted: Poly[] = []) {
      replace(groups.planted, buildPlanted(planted))
      // The label sits 3 m above the middle of the largest part of the top floor.
      const top = floors?.[floors.length - 1]
      const part = top?.polys.reduce((a, b) => (b.outer.length && Math.abs(signedArea(b.outer)) > Math.abs(signedArea(a.outer)) ? b : a))
      const middle = part ? centroid(part.outer) : null
      anchor = top && middle ? new THREE.Vector3(middle.x, top.top + 3, -middle.y) : null
      height = floors?.length ? floors[floors.length - 1].top : 20
      replace(groups.design, floors ? buildDesign(floors, use) : [])
    },
    setContext(data: ContextData | null) {
      replace(groups.context, data ? buildContext(data) : [])
      replace(groups.removed, data ? buildRemoved(data.removed) : [])
    },
    setVisible(envelope: boolean, context: boolean, removed: boolean, design = true) {
      groups.removed.visible = removed
      groups.envelope.visible = envelope
      groups.context.visible = context
      groups.design.visible = design
      render()
    },
    resetView,
    /** The element to place over the roof of the design. */
    setLabel(element: HTMLElement | null) {
      label = element
      placeLabel()
    },
    setHover(callback: typeof onHover) {
      onHover = callback
    },
    stats(): SceneStats {
      const backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL2'
      return {
        backend,
        calls: renderer.info.render.drawCalls,
        triangles: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries,
      }
    },
    /** For measurements: one orbit step, one render. */
    orbit(angle: number) {
      const offset = camera.position.clone().sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle)
      camera.position.copy(controls.target).add(offset)
      camera.lookAt(controls.target)
      draw()
    },
    dispose() {
      observer.disconnect()
      controls.dispose()
      Object.values(groups).forEach((g) => replace(g, []))
      blurred.dispose()
      scenePass.dispose()
      pipeline.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}

export type PlotScene = Awaited<ReturnType<typeof createScene>>
