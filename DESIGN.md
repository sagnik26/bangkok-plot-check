# Design: UI and UX

Status on 8 Dec 2026: built. We tested it in Chrome at 1440 and 1100 px.

[PRD.md](PRD.md) gives the user and the flows. [SPEC.md](SPEC.md) gives the behaviour and the rules.

## References

We captured these public web pages on 8 Dec 2026. They are marketing pages, so we saw only parts of each product.

The screenshots belong to their owners, so they are not in the repo.

| Reference | What we saw | We take | We do not take |
|---|---|---|---|
| [TestFit](https://www.testfit.io/) | dark page; 3D massing with small number cards on top | one large key number in each card; colour by floor use | unit mix detail |
| [Autodesk Forma](https://www.autodesk.com/products/forma-site-design/overview) | white surroundings; coloured design; small floating panel; view toolbar at the bottom; colour legend | all of these | analysis tools |
| [Archistar](https://www.archistar.ai/) | light map; plot with edge lengths; left panel with plot facts and tabs; draw tools at the bottom right | plot facts at the top of the panel; edge lengths on the map | many tabs; sign-up wall |
| [Giraffe](https://www.giraffe.build/) | grey 3D surroundings; warm colours for the new building; lower floors in a different colour | grey surroundings; a different colour for parking floors | colour layers on the whole map |
| [Pascal Editor](https://www.pascal.app/editor) | dark editor; left panel; 3D/2D/Split switch; floating tool bar | the view switch and the floating tool bar | chat panel; dark theme |

## Principles

1. **Result first.** The tool opens on demo plot A with results.
2. **The plot is the centre.** Panels do not cover the plot.
3. **Say what limits the plot.** One plain sentence names the limit rule.
4. **Show each rule in 3D.** A change of an input visibly changes the shape.
5. **Never show a doubtful number.** Show the reason instead.
6. **Fit for a client.** Use a light theme, few colours and clear numbers.

## Layout

Changed on 8 Dec 2026 after user feedback: the first layout had fixed side columns and too many controls.

- The map and the 3D view fill the screen under a thin header.
- The header has the name, the view switch (Map, Map + 3D, 3D) and a Tour button. The first visit opens the walkthrough on example plot A.
- "Your plot" floats at the left. "What you can build" floats at the right.
- Each panel collapses to a small button.
- The map and the 3D camera move their centre to the part that the panels do not cover.
- Below 1280 px, Map + 3D shows the map above the 3D view.

## Inputs panel

| Step | Controls |
|---|---|
| 1. Draw the plot | Draw a plot / Draw again, Clear; area and zone in one line |
| 2. Mark the roads | the tool guesses road edges from the map data and labels them "guess"; click edges to change; one width field for each road |
| 3. Choose the building | Condo or Office |
| More options (closed) | the 60 m² unit or station switch, and the assumptions |

A step shows a green tick when it is complete.

## Views

**Map**
- Shade the ย.9 areas.
- Show the plot outline, the edge lengths and the road edge numbers.

**3D**
- Surroundings in light grey, with no detail.
- The allowed space as a transparent volume with clear edges.
- The selected design inside it, floor by floor.
- Parking floors in grey. Condo or office floors in colour.
- Buttons: reset view, allowed space on/off, surroundings on/off.
- A legend for all colours.
- Hover on any surface shows what it is. A floor shows its number, use, area and height.

## Results panel

Show the parts in this order:

1. **Main limit.** One plain sentence.
2. **Design tabs.** Biggest, More garden and Tower, each with "fits" or "no".
3. **Key numbers.** Total floor area (large), height and floors, usable area, open space, parking.
4. **Verdict.** "Passes all N checks", or the reason why the design is not possible.
5. **Walkthrough** (▶ Tour in the header; opens by itself on the first visit): a six-step story in the 3D view: zone density, road size, setbacks, height from the road, open space and parking, result. Each step gives the rule, the value for this plot, why the rule exists and the clause. The 3D view adds the allowed space at step 3 and the design at step 5.
6. **Closed sections:** Checklist, Floors, Rules that apply.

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
| full-screen views, floating panels, inputs, designs, checklist, states | legend, hover labels, buttons | highlight from a checklist row, comparison table |
