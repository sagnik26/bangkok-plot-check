# Design: UI and UX

Status on 8 Dec 2026: proposed. We have not built or tested it.

[PRD.md](PRD.md) gives the user and the flows. [SPEC.md](SPEC.md) gives the behaviour and the rules.

## References

We captured these public web pages on 8 Dec 2026. They are marketing pages, so we saw only parts of each product.

The images are in `design-refs/`. They belong to their owners, so keep them out of the public repo.

| Reference | What we saw | We take | We do not take |
|---|---|---|---|
| [TestFit](https://www.testfit.io/) ([image](design-refs/1-testfit.jpeg)) | dark page; 3D massing with small number cards on top | one large key number in each card; colour by floor use | unit mix detail |
| [Autodesk Forma](https://www.autodesk.com/products/forma-site-design/overview) ([image](design-refs/2-forma.jpeg)) | white surroundings; coloured design; small floating panel; view toolbar at the bottom; colour legend | all of these | analysis tools |
| [Archistar](https://www.archistar.ai/) ([image](design-refs/3-archistar.jpeg)) | light map; plot with edge lengths; left panel with plot facts and tabs; draw tools at the bottom right | plot facts at the top of the panel; edge lengths on the map | many tabs; sign-up wall |
| [Giraffe](https://www.giraffe.build/) ([image](design-refs/4-giraffe.jpeg)) | grey 3D surroundings; warm colours for the new building; lower floors in a different colour | grey surroundings; a different colour for parking floors | colour layers on the whole map |
| [Pascal Editor](https://www.pascal.app/editor) ([image](design-refs/5-pascal.jpeg)) | dark editor; left panel; 3D/2D/Split switch; floating tool bar | the view switch and the floating tool bar | chat panel; dark theme |

## Principles

1. **Result first.** The tool opens on demo plot A with results.
2. **The plot is the centre.** Panels do not cover the plot.
3. **Say what limits the plot.** One plain sentence names the limit rule.
4. **Show each rule in 3D.** A change of an input visibly changes the shape.
5. **Never show a doubtful number.** Show the reason instead.
6. **Fit for a client.** Use a light theme, few colours and clear numbers.

## Layout (laptop, 1280 px or wider)

```
┌──────────────────────────────────────────────────────────────────────┐
│ ย.9 Plot Feasibility    [Demo A] [Demo C]          Not legal advice  │
├──────────────┬────────────────────────────────┬──────────────────────┤
│ INPUTS 300px │  [Map] [3D] [Split]            │ RESULTS 360px        │
│              │                                │                      │
│ 1 Plot       │                                │ Limit: road is 8 m,  │
│   3,900 m²   │        map and/or 3D view      │ so height < 23 m     │
│   ย.9-30     │                                │                      │
│ 2 Roads      │                                │ [Max area][Open][Twr]│
│   Edge 2  8 m│                                │ 12,345 m² total      │
│ 3 Type       │                                │  9,000 m² usable     │
│   Condo|Office                                │ 7 floors · 21 m      │
│ 4 Options    │                                │                      │
│              │  legend      [draw][edit][fit] │ Checklist | Rules    │
└──────────────┴────────────────────────────────┴──────────────────────┘
```

The numbers in this drawing are examples, not results.

- The default view is **Split**: map on the left, 3D on the right.
- Below 1280 px, show one view at a time.
- Phones are not a target. Show a short notice below 900 px (proposed).

## Inputs panel

| Step | Controls | Behaviour |
|---|---|---|
| 1. Plot | draw, edit, clear, demo plots | shows area and zone area, for example ย.9-30 |
| 2. Roads | click an edge on the map, then enter the width | each road edge gets a number on the map and in the list |
| 3. Type | segmented control: Condo, Office | results update immediately |
| 4. Options | units of 60 m² or larger (condo); station within 500 m (office) | show only the switch for the selected type |
| Assumptions (closed) | floor height, area per parking space, minimum width | show "changed" and a reset button after an edit |

A step that is not complete has a short instruction, for example "Click each edge that faces a road."

## Views

**Map**
- Shade the ย.9 areas.
- Show the plot outline, the edge lengths and the road edge numbers.

**3D**
- Surroundings in light grey, with no detail.
- The allowed space as a transparent volume with clear edges.
- The selected design inside it, floor by floor.
- Parking floors in grey. Condo or office floors in colour.
- Tool bar: reset view, allowed space on/off, surroundings on/off.
- A legend for all colours.

## Results panel

Show the parts in this order:

1. **Limit sentence.** For example: "The road is 8 m, so the building must stay below 23 m."
2. **Design cards.** Maximum area, More open space and Tower.
3. **Key numbers** of the selected design: total floor area (large), usable area, floors, height, open space.
4. **Checklist tab.** One row for each check: rule, required value, actual value, Pass or Fail, clause.
5. **Rules tab.** All applicable rules with clauses, assumptions and items that are out of scope.

- A card of a failed design stays visible and shows the reason.
- If time allows, a row under the pointer highlights its edge or height limit in 3D.

## States

| State | What the user sees |
|---|---|
| Calculation in progress | the old result, dimmed, with "Updating" |
| No road edge | an instruction in place of the results |
| Plot crosses the zone boundary | the drawing and a message; no results |
| Plot outside ย.9 | a message and the button "Go to the nearest ย.9 area" |
| Outline cannot be calculated | "Cannot calculate this outline" and the reason |
| Surroundings loading or not available | results stay; a small notice with "Retry" |
| Area ย.9-4 | a notice about the FAR difference in the official data |

## Visual style

| Token | Value | Use |
|---|---|---|
| `--bg` | `#F7F8FA` | page |
| `--panel` | `#FFFFFF` | panels and cards |
| `--text` | `#111827` | main text |
| `--muted` | `#4B5563` | secondary text |
| `--accent` | `#1D4ED8` | selection, plot outline, allowed space |
| `--road` | `#B45309` | road edges and warnings |
| `--pass` | `#15803D` | pass |
| `--fail` | `#B91C1C` | fail |
| `--zone` | `#8B5E3C` at 25% | ย.9 shade (brown, as on the official map) |
| `--context` | `#D6D9DE` | surrounding buildings |
| `--floor` | `#60A5FA` | condo or office floors |
| `--parking` | `#9CA3AF` | parking floors |
| `--garden` | `#86EFAC` | open space |

- Font: the system font, with `Noto Sans Thai` as a fallback.
- Sizes: 13 px labels, 14 px text, 28 px key number.
- Use tabular figures for all numbers.
- Space in steps of 4 px. Corner radius 8 px.
- Motion: short fades only. No camera animation, except "reset view".

## Accessibility

- Show Pass and Fail with an icon and a word, not only a colour.
- All panel controls work with the keyboard and show a focus ring.
- The map and the 3D view are not the only source: the panels give all numbers as text.

## Priority

| Must | Should | Only if time allows |
|---|---|---|
| three-part layout, Split view, inputs, design cards, checklist, states | legend, tool bar | highlight from a checklist row, comparison table |
