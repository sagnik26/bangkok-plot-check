/** three.js view. It only draws the calculated result. No rules here. */
import * as THREE from 'three/webgpu'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Floor, RoadEdge, Ring } from '../rules/types'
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
  const resetView = () => {
    const span = Math.max(size * 1.5, height * 1.9, 80)
    controls.target.set(0, Math.min(height * 0.35, 60), 0)
    camera.position.set(span * 0.85, span * 0.85, span * 1.15)
    controls.update()
    render()
  }

  const observer = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = host
    if (!w || !h) return
    renderer.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  })
  observer.observe(host)

  return {
    setSite(ring: Ring | null, roads: RoadEdge[]) {
      size = ring ? Math.max(...ring.map((p) => Math.hypot(p.x, p.y))) * 2 : 60
      replace(groups.site, ring ? buildSite(ring, roads) : [])
    },
    setEnvelope(floors: Floor[] | null) {
      replace(groups.envelope, floors ? buildEnvelope(floors) : [])
    },
    setDesign(floors: Floor[] | null) {
      height = floors?.length ? floors[floors.length - 1].top : 20
      replace(groups.design, floors ? buildDesign(floors) : [])
    },
    setContext(data: ContextData | null) {
      replace(groups.context, data ? buildContext(data) : [])
    },
    setVisible(envelope: boolean, context: boolean) {
      groups.envelope.visible = envelope
      groups.context.visible = context
      render()
    },
    resetView,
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
