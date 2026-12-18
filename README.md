<div align="center">

# Bangkok Plot Check

**Live:** [bangkok-plot-check.vercel.app](https://bangkok-plot-check.vercel.app)

**What can you build on a plot in Bangkok zone ย.9?**
Draw a plot. The tool shows the rules that apply, the allowed space in 3D and designs that pass each rule, for a condominium or an office.

![React 19](https://img.shields.io/badge/React-19-149eca?logo=react)
![three.js WebGPU](https://img.shields.io/badge/three.js-WebGPU-000?logo=threedotjs)
![MapLibre](https://img.shields.io/badge/MapLibre-6.21-396cb2?logo=maplibre)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?logo=typescript&logoColor=fff)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

[**Open the tool**](https://bangkok-plot-check.vercel.app) · [How it works](#how-it-works) · [Run it](#run-it) · [Known limits](#known-limits)

![Bangkok Plot Check: a plot on the map at the left, the design in 3D between the real buildings at the right, and the result panel](docs/images/app-map-3d.jpeg)

</div>

> [!IMPORTANT]
> The tool gives an early answer. **It is not legal advice.**

## Features

| | Feature | What you get |
|---|---|---|
| 🗺️ | **Draw any plot** | Click the corners on the map. The tool checks that the plot is inside zone ย.9. On the first visit, a guide shows each step. |
| 🔎 | **Find a place or a plot** | Go to a street or a station. Or give a size and a road width: the tool shows possible plots in zone ย.9 as numbered pins. They are not verified. |
| 🛣️ | **Road edges** | The tool guesses the road edges from the map data and labels each guess. Click an edge to add or remove a road. Enter the real width. |
| 📜 | **Rules with clauses** | **Rules** in the header lists each rule of zone ย.9 with its clause. |
| 🧊 | **Allowed space in 3D** | The space that the building can fill, between the real buildings and roads, in a light model-city style. |
| 🏢 | **Three designs** | Biggest (maximum area), More garden (more open space) and Tower, for a condominium or an office. |
| 🏚️ | **What is on the plot now** | The map and the 3D view mark each existing building that the design replaces. The result says how many. It warns about a public road or a lane across the plot. |
| 📈 | **What would let you build more** | The floor area with a wider road, or with a rail station for an office. |
| 🏠 | **Your own limits** | A maximum number of floors, and a mix of condo unit sizes. The result gives the number of homes. |
| 💰 | **First numbers** | Saleable or lettable area and a construction cost range. The Compare tab shows the three designs together. |
| ✅ | **Checklist** | A pass/fail row for each rule, a floor table for each design, and one sentence about what limits the plot. |
| 🖱️ | **Hover to inspect** | Point at a floor, a road or a building in 3D. Buildings show their height, storeys and footprint. |
| ↔️ | **Map + 3D** | The map and the 3D view side by side or stacked. Drag the bar between them to change their sizes. |
| 📱 | **Phone and tablet** | Drag the corners with a finger. A phone shows one view and one panel at a time. |

All results update without a reload. The browser keeps your plot, roads, building type and options after a reload (localStorage). **Clear** removes the plot.

## Run it

You need Node 22.12 or newer.

```bash
git clone https://github.com/sagnik26/bangkok-plot-check.git
cd bangkok-plot-check
npm install
npm run dev       # development server
```

| Command | What it does |
|---|---|
| `npm test` | rules, geometry, designs, zone check |
| `npm run lint` | ESLint, no warnings allowed |
| `npm run typecheck` | TypeScript type check |
| `npm run check:layers` | import order and import cycles |
| `npm run build` | production build in `dist/` |

Add `?renderer=webgl2` to the address to force the WebGL2 fallback.

## How it works

### The allowed space

1. Convert the plot to local metres.
2. For each floor, calculate one setback for each plot edge. A road edge uses the road setback and the height rule. Another edge uses 2 m, 3 m or 6 m.
3. Remove a strip of that width along each edge (Clipper2).
4. Remove parts that are narrower than 8 m.
5. Stack the floors.

A building of 23 m or more, or 10,000 m² or more, has different setbacks. The tool calculates both cases.

### The designs

The tool tries many floor counts, parking floor counts and footprint sizes. It builds the best candidates and checks them. It keeps the best one that passes.

`src/designs/check.ts` measures the finished floors with its own geometry. It does not trust the generator.

### Smooth in the browser

`solve()` runs in a Web Worker, so the page stays responsive during the design search. The 3D view uses the three.js `WebGPURenderer`, with WebGL2 as the fallback.

## Tech stack

| Part | Choice |
|---|---|
| UI | React 19, Zustand 5 |
| Map | MapLibre GL 6.21, OpenFreeMap tiles |
| 3D | three.js 0.187 (`WebGPURenderer`, WebGL2 fallback) |
| Geometry | Clipper2 (`clipper2-ts`) for the setbacks |
| Build and tests | Vite 8, TypeScript 5.9, Vitest 5, ESLint |
| Hosting | Vercel, with a deploy for each merge to `main` |

## Project structure

```text
src/
├── rules/       every legal figure with its clause (yor9.ts)
├── geometry/    projection and floor shapes
├── designs/     design search, checklist, solve()
├── worker/      runs solve() and the plot search off the main thread
├── site/        zone check, surroundings, road guess, plot search, demo plots
├── state/       inputs (Zustand), the link to the worker, tour logic
├── components/  shared UI parts
├── features/    inputs, plot search, results, rules table, map, 3D view, tour
└── app/         page layout and styles
tests/           unit tests and the import-order test
scripts/         makes the data file for the plot search
docs/            PRD, SPEC, TECH, DESIGN, PLAN
```

Imports go one way: logic → `state` → `components` → `features` → `app`. The first three folders do not import React or three.js.

`tests/layers.test.ts` fails on an import against this order, and on an import cycle. CI runs lint, the type check, the import checks, the tests and the build on each pull request. [docs/IMPORT-RULES.md](docs/IMPORT-RULES.md) gives the full rules.

## Data

| Data | Source |
|---|---|
| Zone shapes | BMA planning portal, 2013 plan |
| Map, buildings and roads | OpenStreetMap data through OpenFreeMap tiles |
| Open ground for the plot search | `constants/data/open-ground.bin`, from OpenStreetMap and Overture Maps buildings (Google Open Buildings, Microsoft), December 2026. This file has the ODbL license, not the MIT license. |
| Place search | Photon (komoot), with OpenStreetMap data. The browser sends the text that you type to this service. |
| Construction cost per m² | Thai Valuers Association, standard building prices 2026–2027, October 2026. You can enter your own rates. |
| Demo plot outlines | OpenStreetMap. They are examples, not legal parcels. Their road widths are assumptions. |

## Assumptions that are not law

- The plot is clear. The tool does not subtract an existing building, and it only warns about a road across the plot.
- 75% of the floor area without parking is saleable or lettable. The other part is corridors, lifts and stairs. This value is not from Bangkok data. You can change it in Options.
- The cost range is an early estimate, not a quotation. It leaves out land, fees, tax on the sale, finance, design, lifts and interior work.
- Floor heights: 3.0 m condo, 3.8 m office, 3.0 m parking.
- 30 m² for each parking space, and the parking area counts in the number of spaces.
- Narrowest buildable part: 8 m.
- Smallest floor in a design: 150 m², or 400 m² in a tall building.
- All walls have windows.
- The road boundary is on the plot edge.
- More open space has 60% of the largest footprint, or less. The tower has 35% of the plot, or less.
- Road guess: an edge faces a road if a road line is within 20 m outside it, about parallel, with no building between. Widths come from the road class (small road 8 m, local 12 m, secondary 16 m, main 20 m). Service lanes are not guessed, because they are often private.

## Known limits

- We read only the relevant clauses. We did not check later amendments of the 2001 ordinance.
- The generator and the checklist use the same rules file. A rule that we read incorrectly passes both.
- The design search is not a proof of the maximum.
- Parking uses full floors. There are no ramps, cores or unit layouts.
- Office parking: BMA cl. 83 counts only the office rooms. The tool does not draw the rooms, so it uses a share of the floor area (75%, editable). A share that is too low gives too few spaces.
- The unit mix gives a number of homes. It is an estimate, not a floor plan.
- A design is one building. There is no podium with a tower.
- Ground for planting is an estimate. The tool removes a 6 m car way and the fire road from the open space, and checks the area that is left. We did not verify if a fire road can count as planted ground, so the tool does not count it.
- A possible plot is open ground on the map, not a legal plot. The tool does not know the owner or if the land is for sale. In a check of 20 matches of 800 m² on aerial photos, about 16 showed open or green ground.
- The plot search gives rectangles along a public road. It does not find irregular plots or plots without a road.
- The open ground is from December 2026. It does not update by itself.
- The map data can miss a building or a road, or show one that is gone. Check the plot on the ground.
- Some tall designs on odd plots have more floors than a developer would build.
- Most surrounding buildings have no height in the map data. The 3D view invents a height from the building size. These heights are only for the picture. Do not use them for shadows or views.
- Not covered: FAR bonus, water-body setbacks, corner splays, area height controls, environmental assessment, the corner height allowance, and roads 80 m or wider.

## Documents

| Document | Contents |
|---|---|
| [PRD.md](docs/PRD.md) | what the tool does, and for whom |
| [SPEC.md](docs/SPEC.md) | the rules and their sources |
| [TECH.md](docs/TECH.md) | technical choices and measurements |
| [DESIGN.md](docs/DESIGN.md) | UI and UX |
| [PLAN.md](docs/PLAN.md) | tasks and schedule |

## Contributing

Issues and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) tells how to set up the project, which checks must pass and the code rules.

## License

[MIT](LICENSE) © 2026 Sagnik Ghosh. The map data is © OpenStreetMap contributors, under the [ODbL](https://www.openstreetmap.org/copyright).
