# Bangkok Plot Check

What can you build on a plot in Bangkok zone ย.9? This browser tool gives an early answer for a condominium or an office.

**It is not legal advice.**

Live link: https://bangkok-plot-check.vercel.app

## What it does

1. Draw a plot of any shape on the map. On the first visit, a guide shows each step.
2. Check the road edges. The tool guesses them from the map data and labels each guess. Click an edge to add or remove a road, and enter the real width.
3. Select condominium or office.

The tool then shows:

- the rules that apply, each with its clause (**Rules** in the header)
- the allowed space in 3D, between the real buildings and roads, in a light model-city style
- up to three designs: Maximum area, More open space and Tower
- a pass/fail checklist and a floor table for each design
- one sentence about what limits the plot

In **Map + 3D**, drag the bar between the two views to change their sizes.

All results update without a reload. The browser keeps your plot, roads, building type and options after a reload (localStorage). **Clear** removes the plot.

## Run it

You need Node 22.12 or newer.

```bash
npm install
npm run dev       # development server
npm test          # rules, geometry, designs, zone check
npm run build
```

Add `?renderer=webgl2` to the address to force the WebGL2 fallback.

## How the allowed space is calculated

1. Convert the plot to local metres.
2. For each floor, calculate one setback for each plot edge. A road edge uses the road setback and the height rule. Another edge uses 2 m, 3 m or 6 m.
3. Remove a strip of that width along each edge (Clipper2).
4. Remove parts that are narrower than 8 m.
5. Stack the floors.

A building of 23 m or more, or 10,000 m² or more, has different setbacks. The tool calculates both cases.

## How the designs are made

The tool tries many floor counts, parking floor counts and footprint sizes. It builds the best candidates and checks them. It keeps the best one that passes.

`src/designs/check.ts` measures the finished floors with its own geometry. It does not trust the generator.

## Code map

| Folder | Contents |
|---|---|
| `src/rules` | every legal figure with its clause (`yor9.ts`) |
| `src/geometry` | projection and floor shapes |
| `src/designs` | design search, checklist, `solve()` |
| `src/worker` | runs `solve()` off the main thread |
| `src/site` | zone check, surroundings, road guess, demo plots |
| `src/state` | inputs (Zustand), the link to the worker, tour logic |
| `src/components` | shared UI parts |
| `src/features` | inputs, results, rules table, map, 3D view (with the city style), tour |
| `src/app` | page layout and styles |

Imports go one way: logic → `state` → `components` → `features` → `app`. `tests/layers.test.ts` fails on an import against this order. The same test fails on an import cycle. CI runs lint, the type check, these import checks, the tests and the build on each pull request. [docs/IMPORT-RULES.md](docs/IMPORT-RULES.md) gives the full rules.

The first three folders do not import React or three.js.

## Data

- Zone shapes: BMA planning portal, 2013 plan.
- Map, buildings and roads: OpenStreetMap data through OpenFreeMap tiles.
- Demo plot outlines: OpenStreetMap. They are examples, not legal parcels. Their road widths are assumptions.

## Assumptions that are not law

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
- A design is one building. There is no podium with a tower.
- The tool does not check the planting. It shows the required area.
- Some tall designs on odd plots have more floors than a developer would build.
- Most surrounding buildings have no height in the map data. The 3D view invents a height from the building size. These heights are only for the picture. Do not use them for shadows or views.
- Not covered: FAR bonus, water-body setbacks, corner splays, area height controls, environmental assessment, the corner height allowance, and roads 80 m or wider.

## Documents

[PRD.md](docs/PRD.md) · [SPEC.md](docs/SPEC.md) (rules and sources) · [TECH.md](docs/TECH.md) (choices and measurements) · [DESIGN.md](docs/DESIGN.md) · [PLAN.md](docs/PLAN.md)
# bangkok-plot-check
