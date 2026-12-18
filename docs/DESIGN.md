# Design: UI and UX

Status on 8 Dec 2026: built. We tested it in Chrome at 1440, 1200 and 1100 px.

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

1. **Learn by doing.** The first visit opens on an empty map with a guide. The user draws a plot in each step.
2. **The plot is the centre.** Panels do not cover the plot.
3. **Say what limits the plot.** One plain sentence names the limit rule.
4. **Show each rule in 3D.** A change of an input visibly changes the shape.
5. **Never show a doubtful number.** Show the reason instead.
6. **Fit for a client.** Use a light theme, few colours and clear numbers.

## Layout

Changed on 8 Dec 2026 after user feedback: the first layout had fixed side columns and too many controls.

- The map and the 3D view fill the screen under a thin header.
- The header has three parts:
  - left: the name, a small "(Zone ย.9)" label and a **§ Rules** button. Rules opens a table of the zone ย.9 rules: the rule, the limit and the source clause.
  - middle: the view switch (Map, Map + 3D, 3D). In Map + 3D on a wide screen, a small floating menu beside the view switch chooses the layout: two icon buttons, side by side and stacked. It sits in the header and takes no room on the map.
  - right: a **Tour** button that opens the guide.
- "Your plot" floats at the left. "What you can build" floats at the right.
- Each panel collapses to a small button.
- The map and the 3D camera move their centre to the part that the panels do not cover.
- Map + 3D has two layouts: side by side (map at the left) and stacked (map above the 3D view). The user chooses on a wide screen, and the tool keeps the choice for the next visit (added on 9 Dec 2026). Below 1280 px, Map + 3D is always stacked and the layout menu does not show.
- **Tablet, 640 to 1279 px** (added on 18 Dec 2026): the panels are beside the views in landscape and below them in portrait. They do not cover the map.
- **Phone, below 640 px** (added on 18 Dec 2026): one view at a time. Each panel opens as a sheet from the bottom, one at a time.
- On a phone or a tablet, a bar with Finish, Undo and Cancel replaces the panels while the user draws. Buttons are 44 px or larger on a touch screen.
- A message on the map never covers a corner of the plot. If there is no free place, it folds to a small button.
- After a change of layout, the map fits the plot again.
- In Map + 3D, a bar between the map and the 3D view changes their sizes. Drag it, or use the arrow keys. Double-click resets it. The tool keeps the size for the next visit.

## Guide

Added on 8 Dec 2026. The guide opens on the first visit and after each reload until the user finishes or skips it. **Tour** in the header opens it again.

- A dark layer covers the page, with a hole over the real control of the step. A card sits next to the hole.
- "Do" steps wait for the action. "Look" steps have Next. Each step has Back and Skip guide.
- The welcome card offers: Start the guide, and Skip.
- Steps 3 and 4 have the link "Use the green plot instead".

| # | Step | Target | Moves on when |
|---|---|---|---|
| 1 | Find zone ย.9 | map, zoomed out to show the zone edge | Next |
| 2 | Start a plot | Draw a plot button; the map shows a green plot with numbered corners 1–4 and a dotted line 25 m around it. A ring pulses around corner 1. | the user clicks Draw or corner 1 (or Next with a usable plot) |
| 3 | Click each corner | map; the card names the next corner, and a ring pulses around it. A click within 14 px of a numbered corner uses that exact corner. | a usable plot inside ย.9 is finished |
| 4 | Check the roads | road fields | Next, when one road or more is marked |
| 5 | Choose the building | Condo or Office | Next |
| 6 | Read the result | results panel | Next |
| 7 | Look at it in 3D | 3D view | Next |
| 8 | Check each rule | checklist (opened; it closes again when the step ends) | Next |
| 9 | All rules in one place | Rules in the header | Next |
| 10 | Try changes | inputs panel | Finish |

The green plot is example plot A without its small notch. It is inside ย.9, and two of its edges face roads.

The guide checks each corner in step 3:

- A corner more than 25 m from the green plot moves to the corner that the guide asked for.
- A corner whose line crosses an earlier line moves the same way.
- The card shows "Corner moved" and the reason. The user then clicks the next corner.

If the finished plot still cannot be used, the card shows the reason. After 4 seconds the guide uses the green plot with its two roads and goes on. The user can click "Use the green plot now" or "Draw again".

## Inputs panel

The panel answers one question: "What did I enter?" (changed on 9 Dec 2026).

| Step | Open | Folded (complete) |
|---|---|---|
| 1. Plot | Draw a plot / Draw again, Clear, the help for corners | "✓ Plot 3,881 m² · ย.9-30 Edit" |
| 2. Roads | the guessed road edges, one width field for each road, the help | "✓ Roads 2 roads · 8 m Edit" ("guessed, check" when a width is a guess) |
| Building | Condo or Office on one line | — |
| ⚙ Options (closed) | the 60 m² unit or station switch, and the assumptions | — |

- A complete step folds into one line. "Edit" opens it again. "Done" folds it.
- Help shows only in an open step.
- The Tour opens the step that it points at.

### Find a plot

- The panel **Find a plot** takes the place of the inputs panel. **Back to your plot** closes it.
- The form has the building type, the size, the size unit, the road width and the area.
- Possible plots are purple, so they do not look like the plot (blue) or the zone (brown).
- A click on a pin or a line in the list only shows the place. **Check this plot** replaces the plot, with Undo.
- The text "Not verified" is always above the list.

## Views

**Map**
- Shade the ย.9 areas.
- Show the plot outline, the edge lengths and the road edge numbers.

**3D**
- Surroundings in soft colours, with windows, roofs, road markings, trees and shadows.
- Only the building outlines and the road lines come from the map data.
- Most buildings have no height in the map data. For these, the tool invents a height from the size of the building, like a model city. The hover text of a building shows its height, storeys (height ÷ 3 m) and footprint, and says if the height is invented (changed on 9 Dec 2026).
- The selected design uses the same style: walls with windows, a light slab at each floor, a roof with equipment. It keeps its own colours: blue glass for an office, blue windows for a condo, a dark open base for parking and a blue roof.
- The road widths are assumed from the road type. The other details are illustrative, and the legend says so.
- No tree comes near the plot.
- The allowed space as a transparent volume with clear edges.
- The selected design inside it, floor by floor.
- Parking floors in grey. Condo or office floors in colour.
- Buttons: reset view, allowed space on/off, surroundings on/off.
- A legend for all colours.
- Hover on any surface shows what it is. A floor shows its number, use, area and height.

## Results panel

The panel answers one question: "What can I build?" Show the parts in this order:

1. **Answer.** The total floor area (large) and a badge "✓ Fits all N rules". The badge also says how many buildings the result removes. A public road across the plot replaces the green badge with a warning. Below it: floors, height, parking, saleable or lettable area and cost.
2. **Why this size.** The main limit in one plain sentence, in small text. Below it, the changes that let the user build more.
3. **Design chips.** Biggest, More garden and Tower. A design that does not fit has a dashed, grey chip with ✕. Its hover text gives the reason.
4. **Details (closed).** One drawer with five tabs: Checklist, Numbers, Compare, Floors, Rules. Numbers has usable area and open space. Rules has the notes of the calculation and the sources.

If the selected design does not fit, a red note with the reason replaces the answer.

## States

| State | What the user sees |
|---|---|
| Calculation in progress | the old result, dimmed, with "Updating" |
| No road edge | an instruction in place of the results |
| Plot crosses the zone boundary | the drawing and a message; no results |
| Plot outside ย.9 | a message, **Auto-fix: move the plot into ย.9** and "Go to the nearest ย.9 area" |
| Outline cannot be calculated | "Cannot calculate this outline" and the reason |
| Surroundings loading or not available | results stay; a small notice with "Retry" |
| Area ย.9-4 | a notice about the FAR difference in the official data |

## Problem card and auto-fix

Added on 8 Dec 2026. The card "⚠ No building yet" (or "One more step") names the first missing step. A primary button fixes the step when the tool can do it safely:

| Problem | Auto-fix |
|---|---|
| Lines cross, or two corners at one place | put the corners in order around the plot; if that fails, use the outer shape |
| Part of the plot outside ย.9 | keep the largest part inside ย.9 |
| Plot outside ย.9 | move the same shape to the nearest place inside ย.9 |
| No road edge, and the map data shows none | mark the longest edge as an assumed 8 m road, labelled "guess" |
| No design fits, or the calculation fails | no auto-fix: the tool cannot add land or change a road width |

- After a fix, a short note says what changed, with **Undo**. The note closes after 8 seconds.
- A change of a corner, a new plot or a demo removes the undo.
- The card fades in and moves up 10 px in 0.28 s, after 0.3 s. A short problem during a road search does not flash. With reduced motion, the card only fades in.
- Place: bottom middle of the view, in the part that the panels do not cover. The plot is in the middle, so the card does not cover it.
- In Map + 3D, only the map shows the card. In the short stacked map, the card hides its step list.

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
| `--floor` | `#2F8CFF` | condo floors |
| `--office` | `#6B6BFF` | office floors |
| `--parking` | `#9CA3AF` | parking floors |
| `--garden` | `#86EFAC` | open space |

| `--line` | `#E5E7EB` | borders and the gap between the map and the 3D view |

### 3D city style

Changed on 9 Dec 2026: the 3D view is a warm model city, after the vgpu modular-city example. The surroundings use warm colours with no blue, so the blue design is the strongest colour in the view.

| Part | Colours | Use |
|---|---|---|
| Background | `#EEE9DF` | 3D view |
| Ground | `#E4DED5` | ground around the plot |
| Surrounding walls | `#EFE5CF`, `#E0C9A0`, `#F1ECE2`, `#E8D5B0`, `#E6DCCB` (most); accents `#DFA999`, `#BCCAA6`, `#E3BB78`, `#D4896A` | one colour for each building, chosen from its position |
| Surrounding windows | `#55636E` to `#7A8995` | a small change of shade for each window |
| Pitched roofs | `#B5532F`, `#C4643A`, `#A84A2C`, `#BD5A34` | small houses with four corners |
| Flat roofs | `#CFC8BB`, roof box `#8E8A82` | all other surrounding buildings |
| Surrounding roads | asphalt `#7D7A76`, yellow dashes `#F0D98C` | dashes on roads 6 m or wider |
| Trees | `#6F8F4E`, `#5F8248`, `#7F9A55`, `#58773F` | along roads; none within 16 m of the plot |
| Design, condo | walls and roof `#2F8CFF` / `#3D97FF`, edges `#1E3A8A` | study model: smooth, with a light of its own (35%) |
| Design, office | walls and roof `#6B6BFF` / `#7A7AFF`, edges `#312E81` | study model, as condo |
| Design, parking | walls `#9CA3AF`, roof `#D1D5DB`, edges `#374151` | parking floors of the design |
| Design floor line | `#FFFFFF`, 0.3 m | a white line at each floor |
| Plot halo | `#C7DAFC` at 90%, 4 m wide | a light band around the plot |
| Plot, your roads, allowed space | `#9FDCAE`, `#D9A05B`, `--accent` at 9% | unchanged |

Sizes in 3D: one window bay is 3.2 m wide. One storey is 3 m high.

The design is a study model, not a real building (changed on 9 Dec 2026). The surroundings have windows. The design has smooth walls in the colour of its use, a white line at each floor and dark edges. A part that another building hides shows through as a ghost (40%). The design is the brightest object in the view. A label "✦ Your building" with the floors and height floats over its roof. The label follows the view, moves gently up and down (not with reduced motion), and does not take the pointer.

The shader draws the windows. Each window has a smooth edge one pixel wide. A far wall shows the average colour of its pattern. A thin dark line marks each floor. Walls are darker near the ground.

Camera and light:
- A 30° lens from further away, so the view looks like a model.
- A sky light and one warm sun with soft shadows. ACES tone mapping at exposure 1.15.
- Tilt-shift: the top and bottom of the view are a little out of focus. A soft vignette (16%) darkens the corners.
- The view draws again only when something changes.

### Controls that float

- Panels, the 3D tool bar and the legend: white at 92%, radius 8–10 px, shadow `0 1px 4px #0001`.
- The Map + 3D resizer: a 12 px wide hit area and a white grip of 6 × 44 px. The line shows `--accent` on hover and on keyboard focus.

### Type and space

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
