# Tech choices and performance

Status on 8 Dec 2026: built and measured (see Results). The user approved the targets below on 8 Dec 2026.

## Choices

| Part | Choice | Why | Rejected |
|---|---|---|---|
| App | Vite, React, TypeScript, static | quick to build and deploy; types catch unit and shape mistakes; no server that can fail | Next.js: no server rendering is necessary |
| 3D | plain three.js, `WebGPURenderer` | WebGPU where available, WebGL2 if not; small scene, direct control | react-three-fiber: not necessary; its WebGPU-first version is in beta |
| Map and plot draw | MapLibre GL, OpenFreeMap tiles, own draw and edit code | free, no API key; corners and road edges share one store | Terra Draw: a second copy of the plot to keep in step. 3D inside the map: we found no released WebGPU renderer for MapLibre |
| Polygon maths | Clipper2 (`clipper2-ts`), exact version pinned | accepts concave shapes and floors that split | our own clip code: too risky. GPU compute: the shapes are small and accuracy is more important |
| Heavy calculation | Web Worker | the page continues to respond | calculation on the main thread |
| Surroundings | vector tiles of the base map (OpenStreetMap), saved for demo plots | real buildings with heights and roads, from a fast CDN | Overpass: returned errors in research and during the build |
| Tests, hosting | Vitest, Vercel | we can check the geometry; public link from the repo | |

React controls the panels, inputs and checklists. One scene module receives the calculated result and draws it.

### Added for the city style (8 Dec 2026)

The city style adds no new package. It uses more parts of three.js and the browser. The model-city look (9 Dec 2026) follows the method of the vgpu modular-city example (MIT). We copied no code:

| Part | Choice | Why |
|---|---|---|
| Windows on walls | a TSL node material (`facadeMaterial` in `cityStyle.ts`) draws the windows in the shader, per bay (3.2 m) and per storey (3 m) | no textures; sharp when near; far walls fade to the average colour, so they do not shimmer |
| Many buildings | `mergeGeometries` from `three/addons`, with vertex colours | one mesh for each material, so few draw calls |
| Trees | `InstancedMesh` | hundreds of trees in one draw call |
| Shadows | one sun with a 2048 px shadow map, `PCFShadowMap` with `shadow.radius` | soft shadows; `PCFSoftShadowMap` is not in the WebGPU renderer |
| Rebuild after a change | the surroundings rebuild 120 ms after the last change | one rebuild takes about 19 ms; a corner drag stays smooth |
| Model-city lens | a 30° camera lens from further away | the view looks like a model; no cost |
| Tilt-shift and vignette | `RenderPipeline` with `pass()`, `gaussianBlur` at half size, mixed by the screen height; `?tiltshift=0` turns it off | the top and bottom of the view are a little out of focus |
| Tone mapping | `ACESFilmicToneMapping` at exposure 1.15, applied once by the pipeline | softer, film-like light |
| Overlapping buildings | the surroundings drop a building whose centre is inside a larger one | the map data has some buildings twice; their walls flickered |
| Map + 3D resizer | a CSS grid variable (`--split`) and pointer events | no layout package; the map and the 3D view resize with their own `ResizeObserver` |

## Frontend design pattern

Data flows in one direction. A pure calculation core feeds a thin 3D adapter. The common name is "functional core, imperative shell".

```
inputs (map, panels)
      ↓
store: plot, roads, building type
      ↓
solve(inputs) in a worker      ← pure: same input, same output
      ↓
result: rules, envelope, designs, checklist
      ↓                    ↓
React panels          scene.update(result)
```

| Rule | Why it helps |
|---|---|
| Rules, geometry and design code never import React or three.js | you can test them alone and change them quickly in the live call |
| Store only the inputs; calculate everything else again | the panels and the 3D view cannot disagree |
| The scene has three groups (surroundings, allowed space, design). Rebuild a group only when its data changes. | less work for each change |
| Give each calculation a number and ignore older results | a fast corner drag cannot show an old building |
| Use Zustand as the store | it is small; React and the scene code can both subscribe |

**Projects that we examined** (folder layouts and some architecture notes, not all the code):

| Project | Pattern | Our decision |
|---|---|---|
| [Pascal Editor](https://github.com/pascalorg/editor) | `core` without three.js, separate `viewer`, rebuilds only what changed | Use the separation. It uses react-three-fiber, but it edits many separate objects. We mostly show a result. |
| [three.js editor](https://github.com/mrdoob/three.js/tree/dev/editor) | central object, event signals, undo commands | Do not use: we need no undo history. |
| [folio-2025](https://github.com/brunosimon/folio-2025) | one `Game` object with subsystems and a frame ticker | Do not use: it is for continuous animation. |
| [That Open components](https://github.com/ThatOpen/engine_components) | plugin-style components, `core` and `front` packages | Use the split between core and browser code. |

**We do not use** entity-component systems, plugin registries or command history. They solve problems that this tool does not have.

## Folder structure

```
gm-assignment/
├── README.md
├── docs/                     PRD, SPEC, TECH, PLAN and DESIGN
├── assets/images/            design reference screenshots (not in the repo)
├── constants/data/           zone shapes, demo plots, saved surroundings
├── index.html
├── src/                      layers, low to high (IMPORT-RULES.md; tests/layers.test.ts checks the order)
│   ├── main.tsx              starts the solver and the app
│   ├── rules/                every legal figure with its clause (yor9.ts), limits, types
│   ├── geometry/             map coordinates to metres, floor shapes, stacked floors
│   ├── designs/              the three designs, independent checklist, solve()
│   ├── site/                 zone check, surroundings, road guess, demo plots
│   ├── worker/               solve() off the main thread
│   ├── state/
│   │   ├── store.ts          inputs only: plot, road edges, building type, options
│   │   ├── solver.ts         sends the inputs to the worker, keeps the result
│   │   ├── layout.ts         space that the panels cover
│   │   └── tour/             tour steps and the corner check (plain TypeScript)
│   ├── components/           shared parts: Panel, NumberField, PlotGuide, format
│   ├── features/             one folder per part of the page; no feature imports another
│   │   ├── inputs/           Your plot panel
│   │   ├── results/          What you can build panel
│   │   ├── rules-modal/      Rules table
│   │   ├── map/              draw the plot, mark road edges
│   │   ├── scene/            renderer, meshes, city style (cityStyle.ts, buildSurroundings.ts), thin React wrapper
│   │   └── tour/             the Tour card and spotlight
│   └── app/                  App.tsx, name, styles
└── tests/                    manual rectangle, demo plots, unusual shapes
```

| Boundary | Why |
|---|---|
| `rules/`, `geometry/`, `designs/`, `site/` are plain TypeScript | you can test them without a browser view |
| `yor9.ts` holds every legal figure | you correct a wrong reading in one place |
| `check.ts` does not use the cut code again | it can find mistakes of the generator |
| `features/scene/` only draws | no rule logic hides in the 3D code |
| imports go from low layers to high layers only | a change in the UI cannot break the rules or geometry |

## What we know about WebGPU

- **Support** ([status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status)):
  - On by default in Chrome and Edge (Windows, Mac), Safari 26 and Firefox on Windows and Mac.
  - Partial on Linux and Android.
- **It is not always faster.** [One benchmark](https://3d-asset.com/guides/threejs-webgpurenderer-vs-webglrenderer-benchmark) used one Windows laptop and 4,176 separate objects. CPU time per frame was:
  - 48 ms for WebGPU
  - 28 ms for the older WebGL renderer
  - 62 ms for the WebGL2 fallback
- With batches, WebGPU needed 3 ms and WebGL needed 8 ms.

Thus the design below is more important than the API.

## What makes it fast, and why

| Technique | Why it helps |
|---|---|
| Merge the surrounding buildings into one or two meshes | each separate object costs CPU time in every frame |
| Draw again only when the camera or data changes | no work when idle; the laptop stays cool |
| Calculate geometry in a Web Worker | the page does not stop when you drag a plot corner |
| Calculate only what changed | a camera move calculates nothing; surroundings load again only when the plot moves |
| Dispose of old geometry on each update | memory does not increase during a long session |
| Limit the pixel ratio to 2 | high-density screens do not draw unnecessary pixels |
| Compile materials before the first frame, behind a load indicator | no visible stop |
| Standard materials only, no custom shaders | a change to the WebGL renderer stays small |

## How we measure

| What | Target | Method |
|---|---|---|
| Frame time during orbit | median ≤ 16.7 ms, 95th percentile ≤ 33 ms | scripted orbit, one render per animation frame; record frame intervals and render time with `performance.now()` |
| Draw calls and triangles | ≤ 50 calls, ≤ 500,000 triangles | `renderer.info` |
| Geometry calculation | ≤ 200 ms | `performance.measure` in the worker |
| Time from a change to the new screen | ≤ 1 s | measure from the input to the next frame |
| Time from page open to first result | ≤ 3 s on demo plot A | Chrome DevTools performance trace |
| Memory after 50 changes | the geometry count does not increase | `renderer.info.memory` |

- **Machine:** measure on your laptop. Then measure again with 4× CPU slowdown in DevTools. The slowdown does not simulate a weaker graphics chip.
- **Worst case:** use the densest plot location, a plot with many corners and a design at the full 7:1 floor area ratio.
- **Trap:** many renders in one loop make the WebGPU renderer look faster than it is. Time one render per frame.
- **Record** the machine, browser, renderer and results in this file.

## Results (8 Dec 2026)

Machine: the user's Mac (8 logical cores), Chrome 158, window 1440 × 671 at pixel ratio 2, production build on localhost.

| Measure | Target | WebGPU | WebGL2 fallback |
|---|---|---|---|
| Frame interval in orbit, median / 95th | ≤ 16.7 / 33 ms | 16.7 / 17.7 ms | 16.7 / 17.8 ms |
| Render time, median | — | 1.1 ms | 0.9 ms |
| Draw calls / triangles (demo A) | ≤ 50 / 500,000 | 14 / 6,503 | 14 / 6,503 |
| Change of building type to new result | ≤ 1 s | 56 ms | not measured |
| Geometry count after 50 changes | no increase | 13 → 13 | not measured |

With 4× CPU slowdown (WebGPU): first result 0.7 s, 3D ready 1.1 s, orbit 16.6 / 17.9 ms, type change 80 ms, load of demo C 0.6 s.

Calculation time in Node, same machine:

| Plot | Time |
|---|---|
| demo A | 10–40 ms |
| demo C | 0.3–0.4 s |
| 440 × 440 m | 0.07–0.17 s |
| 60 jagged corners | 0.5 s |

- The 200 ms geometry target is **not met** for demo C and for plots with many corners. The page stays responsive because a worker does the work.
- We kept WebGPU. Both paths meet the frame target. We did not test the older `WebGLRenderer`.
- We did not test other browsers or a weaker graphics chip.

### After the city style (8 Dec 2026)

Same machine, Chrome, window 1440 × 900 at pixel ratio 2, demo plot A.

| Measure | Before | After |
|---|---|---|
| Frames per second in orbit (WebGPU) | 59.8 | 59.6 |
| CPU time for each frame | 0.5 ms | 0.9 ms |
| Draw calls / triangles | 14 / 6,503 | 31 / about 22,600 |
| Frames per second with 4× CPU slowdown | 60 | 60 |
| Frames per second (WebGL2 fallback) | 60 | 60 |
| Hover check | 0.7 ms | 2 ms (12 ms at most) |
| 3D code, gzip | 240 kB | 244 kB |

All values stay inside the targets.

### After the model-city look (9 Dec 2026)

Same machine and window, demo plot A.

| Measure | City style | Model-city look |
|---|---|---|
| Frames per second in orbit (WebGPU) | 59.6 | 59.9 (95th percentile 17.2 ms) |
| Frames per second with 4× CPU slowdown | 60 | 59.9 |
| Frames per second (WebGL2 fallback) | 60 | 56.8 |
| Draw calls / triangles | 31 / about 22,600 | 62 / about 22,600 (post passes and shadows) |
| 3D code, gzip | 244 kB | 247 kB |
