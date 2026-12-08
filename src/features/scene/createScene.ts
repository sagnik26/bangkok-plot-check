/** three.js view. It only draws the calculated result. No rules here. */
import * as THREE from 'three/webgpu'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Floor, RoadEdge, Ring } from '../../rules/types'
import { buildContext, buildDesign, buildEnvelope, buildSite, type ContextData } from './buildMeshes'

export type SceneStats = { backend: string; calls: number; triangles: number; geometries: number }

export async function createScene(host: HTMLElement) {
  const forceWebGL = new URLSearchParams(location.search).get('renderer') === 'webgl2'
  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL })
  await renderer.init()
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setClearColor(0xeef1f5)
  host.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f98, 2.1))
  const sun = new THREE.DirectionalLight(0xffffff, 1.4)
  sun.position.set(-120, 220, 160)
  scene.add(sun)

  const camera = new THREE.PerspectiveCamera(38, 1, 1, 4000)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.maxPolarAngle = Math.PI / 2 - 0.05
  controls.minDistance = 20
  controls.maxDistance = 900

  let queued = false
  const render = () => {
    if (queued) return
    queued = true
    requestAnimationFrame(() => {
      queued = false
      renderer.render(scene, camera)
    })
  }
  controls.addEventListener('change', render)

  const groups = { context: new THREE.Group(), site: new THREE.Group(), envelope: new THREE.Group(), design: new THREE.Group() }
  scene.add(...Object.values(groups))

  const replace = (group: THREE.Group, objects: THREE.Object3D[]) => {
    for (const child of group.children) {
      const mesh = child as THREE.Mesh
      mesh.geometry?.dispose()
    }
    group.clear()
    if (objects.length) group.add(...objects)
    render()
  }

  let size = 60
  let height = 20
  let inset = { left: 0, right: 0, bottom: 0 }
  const resetView = () => {
    // Pull back when panels cover part of the view.
    const w = host.clientWidth || 1
    const h = host.clientHeight || 1
    const visible = Math.max(0.3, Math.min((w - Math.abs(inset.right - inset.left)) / w, (h - inset.bottom) / h))
    const span = Math.max(size * 1.5, height * 1.9, 80) / Math.min(1, visible * 1.4)
    controls.target.set(0, Math.min(height * 0.35, 60), 0)
    camera.position.set(span * 0.85, span * 0.85, span * 1.15)
    controls.update()
    render()
  }

  // Floating panels cover the sides. Move the picture centre to the visible part.
  const fitCamera = () => {
    const { clientWidth: w, clientHeight: h } = host
    if (!w || !h) return
    renderer.setSize(w, h)
    const shift = Math.min(inset.right - inset.left, w * 0.6)
    const full = w + Math.abs(shift)
    // A card at the bottom: draw a taller frame and show its lower part, so the picture moves up.
    const up = Math.min(inset.bottom, h * 0.6)
    const fullH = h + up
    camera.aspect = full / fullH
    camera.setViewOffset(full, fullH, shift > 0 ? shift : 0, up, w, h)
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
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
    setDesign(floors: Floor[] | null, use?: string) {
      height = floors?.length ? floors[floors.length - 1].top : 20
      replace(groups.design, floors ? buildDesign(floors, use) : [])
    },
    setContext(data: ContextData | null) {
      replace(groups.context, data ? buildContext(data) : [])
    },
    setVisible(envelope: boolean, context: boolean, design = true) {
      groups.envelope.visible = envelope
      groups.context.visible = context
      groups.design.visible = design
      render()
    },
    resetView,
    setInset(left: number, right: number, bottom = 0) {
      if (left === inset.left && right === inset.right && bottom === inset.bottom) return
      inset = { left, right, bottom }
      fitCamera()
      resetView()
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
      renderer.render(scene, camera)
    },
    dispose() {
      observer.disconnect()
      controls.dispose()
      Object.values(groups).forEach((g) => replace(g, []))
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}

export type PlotScene = Awaited<ReturnType<typeof createScene>>
