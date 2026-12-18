# Plan: Bangkok plot feasibility tool (zone ย.9)

**Status:** approved on 8 Dec 2026. Phases 0 to 5 are built. The deploy, the public repo and the submission are open.
**Source:** [PRD.md](PRD.md) (what), [SPEC.md](SPEC.md) (behaviour and rules), [TECH.md](TECH.md) (stack and structure), [DESIGN.md](DESIGN.md) (UI and UX).
**Complexity:** high. The geometry and the legal rules have most of the risk.
**Deadline:** Thu 10 Dec 2026, 14:32 IST.

## Summary

The user draws a plot in zone ย.9, marks its road edges and selects condo or office. The tool shows the rules, the allowed space in 3D and at least two passing designs with checklists. All updates occur without a reload.

## Conventions

Use these:

- File names: `camelCase.ts` for modules, `PascalCase.tsx` for components.
- Units: metres and square metres.
- Errors: the solver returns a result or a plain reason. It never returns a guessed number.
- Tests: Vitest, in `tests/`.
- Text in the tool: follow `.claude/rules/writing-ste.md`.

## Schedule (IST)

| Phase | When | Result |
|---|---|---|
| 0. Setup and tests | Tue 17:00–18:00 | renderer and surroundings source selected |
| 1. Core | Tue 18:00–21:15 | allowed space correct in tests |
| 2. Map and 3D | Tue 21:15–00:30 | first live link |
| 3. Designs | Wed 08:00–12:00 | two passing designs |
| 4. Surroundings and panels | Wed 12:00–17:00 | all PRD cases work |
| 5. Break tests and polish | Wed 17:00–21:00 | feature freeze |
| 6. Submit | Wed 21:00 to Thu 11:30 | submission accepted |

## Tasks

### Phase 0: setup and tests

- [ ] **0.0** The user exports the planning session with `/export`. Start the code work in a new session.
- [x] **0.1** Initialise git on `main`. Ignore `ASSIGNMENT.md`, `transcripts/`, `design-refs/` and `.claude/`.
- [x] **0.2** Create the Vite, React and TypeScript project with Vitest.
- [x] **0.3** Do the renderer test from `TECH.md`. Record the results there.
- [x] **0.4** Test the map tiles as the source of buildings and heights.
- [x] **0.5** Check the road access of both demo plots. Replace a plot if it has none.
- [x] **0.6** Add the road edges and assumed widths to `data/demo-plots.geojson`, so that a demo plot gives results immediately.
- [ ] **0.7** Deploy the empty app to Vercel, to find deploy problems early. Ask the user first.
- [x] **0.8** Start `NOTES.md`: decisions and AI mistakes, for the write-up. Ignore it in git.
- **Validate:** `npm test` and `npm run build` pass.

### Phase 1: core

- [x] **1.1** Compare the height and setback clauses with the Thai text. Find out if the 9 m rule applies to a floor or to the building.
- [x] **1.2** Write the tests first: a manual rectangle, an L-shape and both demo plots.
- [x] **1.3** `rules/yor9.ts`: every figure with its clause.
- [x] **1.4** `rules/limits.ts`: calculate one setback for each edge at each height `h`. Measure from the plot edge.
  - Road edge with road width `W`: use the largest of these:
    - road setback: `6 − W/2` if `W` < 10 m, `W/10` if 10 to 20 m, 2 m if over 20 m
    - height rule: `h/2 − W`
    - 6 m for a high-rise or extra-large building
  - Other edge: 2 m for floors 1 and 2 up to 9 m, 3 m from floor 3 or above 9 m (assume windows on all sides), and 6 m for a high-rise or extra-large building.
- [x] **1.5** `geometry/project.ts`: convert map coordinates to metres.
- [x] **1.6** `geometry/floorPolygon.ts`: remove the setback strips with Clipper2. Remove parts under 8 m wide.
- [x] **1.6a** Reject an outline with lines that cross, or with less than 50 m².
- [x] **1.7** `geometry/envelope.ts`: stack the floors. Calculate the normal and high-rise cases separately.
- **Validate:** `npm test`. The rectangle result agrees with the manual calculation.

### Phase 2: map and 3D

- [x] **2.1** `app/store.ts`: inputs only. Build the three-part layout and the style tokens from `DESIGN.md`.
- [x] **2.2** `map/PlotMap.tsx`: draw and edit the plot, mark road edges, enter widths.
- [x] **2.3** `site/zones.ts`: accept only a plot that is fully inside ย.9. Find the nearest ย.9 area. Show zone numbers in Arabic digits.
- [x] **2.4** `scene/`: show the plot and the allowed space, with the colours from `DESIGN.md`.
- [ ] **2.5** Deploy the new version to the live link.
- **Validate:** a new plot on the live link changes the 3D shape.

### Phase 3: designs

- [x] **3.1** `designs/generate.ts`:
  1. Limit the footprint so that the open space passes.
  2. Add floors until the floor area ratio or the height stops them.
  3. Put the required parking in the lower floors. The count depends on the area, so repeat until the count is stable.
- [x] **3.2** Make three designs:
  - Maximum area: the most floor area that passes.
  - More open space: a footprint of 60% of the Maximum area footprint.
  - Tower: the high-rise or extra-large case.
- [x] **3.3** `designs/check.ts`: measure the finished floors without the generator code. Check each of these:
  - floor area ratio, open space and open space ratio
  - road setbacks, boundary setbacks and height from each road
  - high-rise and extra-large: road width, 12 m frontage, 12 m access and 6 m fire road
  - building frontage within 20 m of a road (BMA cl. 53)
  - parking count
  - office road or station condition
  - required planted area (shown, not pass or fail)
- [x] **3.4** `worker/solve.worker.ts`: run the calculation off the main thread. Ignore old results.
- **Validate:** demo plot A gives two passing designs for condo and for office.

### Phase 4: surroundings and panels

- [x] **4.1** `site/surroundings.ts`: load buildings and roads. Save the data of the demo plots.
- [x] **4.2** `ui/`: the limit sentence, design cards, checklist and rules tabs, and the "not legal advice" notice.
- [x] **4.3** Add a message for each edge case in the PRD and each state in `DESIGN.md`.
- [x] **4.5** Show the notices for ย.9-4 and for roads of 80 m or wider.
- [x] **4.4** Add the switches: station within 500 m, and units of 60 m² or larger.
- **Validate:** check each row of the PRD edge case table in the browser.

### Phase 5: break tests and polish

- [x] **5.1** Try unusual shapes, very small plots, narrow plots and fast corner drags.
- [x] **5.2** Measure the performance targets. Record the results in `TECH.md`.
- [x] **5.3** Improve the layout and the text. Add the "Should" items from `DESIGN.md`.
- **Validate:** no passing design breaks a limit. Add no features after Wed 21:00.

### Phase 6: submit

- [x] **6.1** Write the README.
- [ ] **6.2** Make the repo public. Ask the user first.
- [ ] **6.3** The user writes the submission document. Keep 3 hours for it. Use `NOTES.md`.
- [ ] **6.4** Submit by Thu 11:30. Correct any rejected links.

## Validation

```bash
npm test
npm run build
npm run preview   # then check manually in the browser
```

## Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Geometry fails on unusual shapes | high | tests first; if tests still fail at Tue 23:00, use the largest setback on all edges |
| We read a rule incorrectly | high | clause check, one rules file, stricter reading with a label |
| Phase 1 is late | medium | remove the tower design first |
| WebGPU is slow or draws incorrectly | medium | use the WebGL renderer |
| Surroundings do not load | medium | saved data for demo plots |
| A demo plot has no road access | medium | check in task 0.5 and replace it |

## Changes during the build

- The side setback of BMA cl. 54 applies by floor, not by building height.
- The front open space of cl. 52(6) is an alternative to cl. 53.
- Surroundings come from the base map tiles.
- The tool has its own draw and edit code instead of Terra Draw.
- New assumptions: smallest floor 150 m², tall building 400 m²; tower footprint 35% of the plot or less.
- Task 0.3: we measured the renderer in the finished app.
- Task 0.0 is open: the planning and the code are in one session. A copy of the transcript before the code is in `transcripts/`.

## Approved decisions

The user approved these on 8 Dec 2026:

- Minimum width of 8 m.
- Floor heights: 3.0 m for condo, 3.8 m for office.
- A switch for units of 60 m² or larger, and a station yes/no switch.
- The office 10,000 m² limit includes the parking floors.
- The performance targets in `TECH.md`.
- The tool shows the required planted area, not a pass. A simple 3D model cannot prove the planting. (Changed on 18 Dec 2026: the checklist now passes or fails an estimate.)
- A parking floor is 3.0 m high.
- With "units of 60 m² or larger", the unit count is the area without parking ÷ 60. This is the highest possible count.
- More open space uses 60% of the Maximum area footprint.
- Other boundaries use the setbacks for walls with windows.
- A demo plot has preset road widths. The tool labels them as assumptions.

## Acceptance

- [ ] The live link meets all requirements of the brief.
- [ ] All tests pass.
- [ ] Two passing designs for each building type on demo plot A.
- [ ] Submitted before the deadline.
