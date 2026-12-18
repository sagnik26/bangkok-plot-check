/** Reads constants/data/open-ground.bin. scripts/open-ground.mjs makes the file and names its sources. */
import type { Frame } from '../geometry/project'
import type { Pt } from '../rules/types'

type Header = {
  frame: Frame
  half: [number, number]
  cell: number
  block: number
  blocks: [number, number][]
  unit: number
  kinds: string[]
  names: string[]
  segments: number
}
export type RoadLine = { a: Pt; b: Pt; kind: string; name: string | null }
export type OpenGround = {
  frame: Frame
  /** Side of one square of the grid, m. */
  cell: number
  roads: RoadLine[]
  /** True if the map data shows nothing at this place, and the place is in zone ย.9. */
  isFree: (x: number, y: number) => boolean
}

export function readOpenGround(buffer: ArrayBuffer): OpenGround {
  const size = new DataView(buffer).getUint32(0, true)
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size))) as Header
  const bytes = (h.block * h.block) / 8
  const start = 4 + size
  const blocks = new Map(h.blocks.map(([x, y], i) => [y * 100_000 + x, new Uint8Array(buffer, start + i * bytes, bytes)]))
  // A copy, because a list of 16-bit numbers must start at an even place.
  const numbers = new Int16Array(buffer.slice(start + h.blocks.length * bytes))
  const roads = Array.from({ length: h.segments }, (_, i): RoadLine => {
    const [ax, ay, bx, by, kind, name] = numbers.subarray(i * 6, i * 6 + 6)
    return { a: { x: ax * h.unit, y: ay * h.unit }, b: { x: bx * h.unit, y: by * h.unit }, kind: h.kinds[kind], name: h.names[name] ?? null }
  })
  return {
    frame: h.frame,
    cell: h.cell,
    roads,
    isFree: (x, y) => {
      const cx = Math.floor((x + h.half[0]) / h.cell), cy = Math.floor((y + h.half[1]) / h.cell)
      const block = blocks.get(Math.floor(cy / h.block) * 100_000 + Math.floor(cx / h.block))
      if (!block) return false
      const at = (cy % h.block) * h.block + (cx % h.block)
      return (block[at >> 3] & (1 << (at & 7))) !== 0
    },
  }
}

export async function loadOpenGround(url: string): Promise<OpenGround> {
  const response = await fetch(url)
  if (!response.ok || !response.body) throw new Error(`${response.status}`)
  return readOpenGround(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}
