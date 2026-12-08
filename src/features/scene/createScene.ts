/** three.js view. It only draws the calculated result. No rules here. */
import * as THREE from 'three/webgpu'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { gaussianBlur } from 'three/addons/tsl/display/GaussianBlurNode.js'
import { abs, float, length, mix, pass, screenUV, smoothstep, uniform, vec2 } from 'three/tsl'
import type { Floor, RoadEdge, Ring } from '../../rules/types'
import { buildDesign, buildEnvelope, buildSite } from './buildMeshes'
import { buildContext, ownerOf, type BuildingInfo, type ContextData, type PartIndex } from './buildSurroundings'
import { flatRoof, signedArea, walls } from './cityStyle'
import { centroid } from '../../geometry/measure'

export type SceneStats = { backend: string; calls: number; triangles: number; geometries: number }
/** What a click picked: the design, an existing building, or nothing. */
export type Picked = { kind: 'design' } | { kind: 'building'; info: BuildingInfo } | null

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
  // The card of a picked existing building follows its roof in the same way.
  let card: HTMLElement | null = null
  let cardAnchor: THREE.Vector3 | null = null
  const place = (element: HTMLElement | null, at: THREE.Vector3 | null, show: boolean) => {
    if (!element) return
    if (at && show) projected.copy(at).project(camera)
    const { clientWidth: w, clientHeight: h } = host
    const x = ((projected.x + 1) / 2) * w, y = ((1 - projected.y) / 2) * h
    const inside = Boolean(at && show) && projected.z < 1 && x > 0 && x < w && y > 0 && y < h
    element.style.visibility = inside ? 'visible' : 'hidden'
    if (inside) element.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
    // Near the top or the right of the view, a card opens below or to the left, so that it stays in view.
    element.dataset.below = String(y < 240)
    element.dataset.left = String(x > w - 280)
  }
  const placeLabel = () => {
    place(label, anchor, groups.design.visible)
    place(card, cardAnchor, groups.context.visible)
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

  const groups = { context: new THREE.Group(), site: new THREE.Group(), envelope: new THREE.Group(), design: new THREE.Group(), pick: new THREE.Group() }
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
    const data = hit.object.userData as { tip?: string; floors?: Floor[]; use?: string }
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
      const targets = [groups.design, groups.site, groups.envelope, groups.context].filter((g) => g.visible)
      const hits = ray.intersectObjects(targets, true).filter((h) => (h.object as THREE.Mesh).isMesh && tipFor(h))
      // The allowed space is see-through: prefer the building or plot behind it.
      let hit = hits[0]
      if (hit?.object.parent === groups.envelope) hit = hits.find((h) => h.object.parent === groups.design || h.object.parent === groups.site) ?? hit
      const text = hit ? tipFor(hit) : null
      // A hand over what a click can pick: the design and the existing buildings.
      const clickable = hit && (hit.object.parent === groups.design || hit.object.userData.parts)
      renderer.domElement.style.cursor = clickable ? 'pointer' : ''
      onHover(text ? { text, x: event.clientX - r.left, y: event.clientY - r.top } : null)
    })
  }
  renderer.domElement.addEventListener('pointermove', move)
  renderer.domElement.addEventListener('pointerleave', () => {
    cancelAnimationFrame(hoverFrame)
    onHover(null)
  })

  // Click: pick the design or an existing building. A drag turns the view, so it is not a click.
  let onPick: (picked: Picked) => void = () => {}
  const white = new THREE.Color(0xffffff)
  // Orange outline of the picked building. It does not test depth, so it shows through other buildings (x-ray).
  const outlineMaterial = new THREE.LineBasicMaterial({ color: 0xf59e0b, depthTest: false, transparent: true })
  // A light orange tint on the walls and roof that the camera sees.
  const tintMaterial = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
  const showOutline = (info: BuildingInfo | null) => {
    const points: number[] = []
    if (info) {
      for (const ring of [info.poly.outer, ...info.poly.holes])
        ring.forEach((a, i) => {
          const b = ring[(i + 1) % ring.length]
          points.push(a.x, 0.2, -a.y, b.x, 0.2, -b.y, a.x, info.height, -a.y, b.x, info.height, -b.y, a.x, 0.2, -a.y, a.x, info.height, -a.y)
        })
    }
    const lines: THREE.Object3D[] = []
    if (info) {
      // Walls and roof have different attributes, so they stay two meshes.
      for (const g of [walls(info.poly, 0, info.height, white), flatRoof(info.poly, info.height + 0.05, white)]) {
        const tint = new THREE.Mesh(g, tintMaterial)
        tint.renderOrder = 19
        lines.push(tint)
      }
    }
    if (points.length) {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
      const outline = new THREE.LineSegments(g, outlineMaterial)
      outline.renderOrder = 20
      lines.push(outline)
    }
    replace(groups.pick, lines)
    const middle = info ? centroid(info.poly.outer) : null
    cardAnchor = info && middle ? new THREE.Vector3(middle.x, info.height + 2, -middle.y) : null
  }
  const pickAt = (clientX: number, clientY: number): Picked => {
    const r = renderer.domElement.getBoundingClientRect()
    pointer.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1)
    ray.setFromCamera(pointer, camera)
    const targets = [groups.design, groups.context].filter((g) => g.visible)
    const hit = ray.intersectObjects(targets, true).find((h) => (h.object as THREE.Mesh).isMesh)
    if (!hit) return null
    if (hit.object.parent === groups.design) return { kind: 'design' }
    const parts = hit.object.userData.parts as PartIndex | undefined
    const info = parts && hit.faceIndex != null ? ownerOf(parts, hit.faceIndex * 3) : null
    return info ? { kind: 'building', info } : null
  }
  let press: { x: number; y: number; t: number } | null = null
  renderer.domElement.addEventListener('pointerdown', (event) => {
    press = event.button === 0 ? { x: event.clientX, y: event.clientY, t: performance.now() } : null
  })
  renderer.domElement.addEventListener('pointerup', (event) => {
    if (!press) return
    const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y)
    const long = performance.now() - press.t > 600
    press = null
    if (moved > 5 || long) return
    const picked = pickAt(event.clientX, event.clientY)
    showOutline(picked?.kind === 'building' ? picked.info : null)
    onPick(picked)
  })

  return {
    setSite(ring: Ring | null, roads: RoadEdge[]) {
      size = ring ? Math.max(...ring.map((p) => Math.hypot(p.x, p.y))) * 2 : 160
      replace(groups.site, ring ? buildSite(ring, roads) : [])
    },
    setEnvelope(floors: Floor[] | null) {
      replace(groups.envelope, floors ? buildEnvelope(floors) : [])
    },
    setDesign(floors: Floor[] | null, use?: string) {
      // The label sits 3 m above the middle of the largest part of the top floor.
      const top = floors?.[floors.length - 1]
      const part = top?.polys.reduce((a, b) => (b.outer.length && Math.abs(signedArea(b.outer)) > Math.abs(signedArea(a.outer)) ? b : a))
      const middle = part ? centroid(part.outer) : null
      anchor = top && middle ? new THREE.Vector3(middle.x, top.top + 3, -middle.y) : null
      height = floors?.length ? floors[floors.length - 1].top : 20
      replace(groups.design, floors ? buildDesign(floors, use) : [])
    },
    setContext(data: ContextData | null) {
      // A new set of buildings: the old pick no longer exists.
      if (groups.pick.children.length) {
        showOutline(null)
        onPick(null)
      }
      replace(groups.context, data ? buildContext(data) : [])
    },
    /** Called after each click with what it picked. */
    setPick(callback: typeof onPick) {
      onPick = callback
    },
    /** The card to place over the picked building. */
    setCard(element: HTMLElement | null) {
      card = element
      placeLabel()
    },
    /** Remove the outline of the picked building. */
    clearPick() {
      showOutline(null)
    },
    setVisible(envelope: boolean, context: boolean, design = true) {
      groups.envelope.visible = envelope
      groups.context.visible = context
      groups.pick.visible = context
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
      outlineMaterial.dispose()
      tintMaterial.dispose()
      blurred.dispose()
      scenePass.dispose()
      pipeline.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}

export type PlotScene = Awaited<ReturnType<typeof createScene>>
