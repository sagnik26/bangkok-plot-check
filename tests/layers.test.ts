/**
 * Imports go one way: from the lower layers to the higher layers, never back.
 * A feature never imports another feature. This test reads every import in src/.
 * docs/IMPORT-RULES.md explains the rules. CI runs this test (npm run check:layers).
 */
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, normalize, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = join(__dirname, '..', 'src')

/** Layer of each top folder. A file can import its own folder and the lower layers only. */
const LAYER: Record<string, number> = {
  rules: 0,
  geometry: 1,
  designs: 2,
  site: 2,
  worker: 3,
  state: 4,
  components: 5,
  features: 6,
  app: 7,
}

/** The unit that a file belongs to: a top folder, or one feature in features/. */
function unit(file: string): string {
  const parts = relative(SRC, file).split(/[\\/]/)
  return parts[0] === 'features' ? `features/${parts[1]}` : parts[0]
}
const layerOf = (u: string) => LAYER[u.split('/')[0]]

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
  )
}

const IMPORT = /(?:from\s+|import\s*\(\s*|import\s+|new URL\(\s*)['"](\.{1,2}\/[^'"?]+)/g

function violations(): string[] {
  const found: string[] = []
  for (const file of files(SRC)) {
    if (dirname(file) === SRC) continue // main.tsx starts the app and may import any layer
    const from = unit(file)
    for (const m of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      const target = normalize(join(dirname(file), m[1]))
      if (!target.startsWith(SRC)) continue // data outside src/
      const to = unit(target)
      if (to === from) continue
      const bad =
        layerOf(to) === undefined ||
        layerOf(from) === undefined ||
        layerOf(to) > layerOf(from) ||
        (layerOf(to) === layerOf(from) && to !== from)
      if (bad) found.push(`${relative(SRC, file)} imports ${m[1]} (${from} → ${to})`)
    }
  }
  return found
}

describe('layers', () => {
  it('has no import from a higher layer, and no import between features', () => {
    expect(violations()).toEqual([])
  })

  it('knows every top folder in src/', () => {
    const top = readdirSync(SRC, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)
    expect(top.filter((t) => LAYER[t] === undefined)).toEqual([])
  })
})
