# PRD: Bangkok plot feasibility tool (zone ย.9)

[SPEC.md](SPEC.md) gives the figures, the clause references and the technical approach. [DESIGN.md](DESIGN.md) gives the UI and UX.

## Problem Statement

A real estate developer in Bangkok owns a plot. Before they pay an architect, they need to know **what they can build on it: how big, how tall and what it might look like**.

- The rules are different in each zone.
- The rules are in several documents, often only in Thai.
- The rules interact. The size of a building changes the setbacks and the necessary road width.
- The headline floor area figure of a zone can be more than the plot can hold.

**Core pain:** the developer cannot quickly tell what the plot allows, or which rule limits it.

## Target User & Core Use Case

**User:** a developer or land owner who is not an expert in Thai building law.

**Use case:** an early feasibility check of one plot in zone ย.9, for a condominium or an office. The user then decides if an architect is worth the cost.

**Value:** in minutes, the user sees the applicable rules, the allowed space and at least two designs that fit.

## Core User Flows

### Happy path

1. Open the tool. It shows a Bangkok map with the ย.9 areas shaded, on a demo plot.
2. Draw a plot of any shape inside a shaded area, or load a demo plot.
3. Mark each edge that faces a road, and enter the width of each road.
4. Select the building type: condominium or office.
5. Read the applicable rules. Each rule shows its source clause.
6. Look at the allowed space in 3D, among the real buildings and roads.
7. Compare at least two passing designs. Each design shows:
   - total floor area and usable area after parking
   - height and number of floors
   - open space
   - a pass/fail checklist
8. Change the plot, road or building type. The tool updates everything immediately, without a reload.

### Designs shown

| Design | Meaning | Counts towards the two |
|---|---|---|
| Maximum area | the most floor space that the rules allow | yes |
| More open space | a smaller footprint and more garden | yes |
| Tower | a taller design that needs a sufficiently wide road | extra; if it fails, the tool shows why |

## MVP Scope

### In Scope (v1 Must-Haves)

- One zone, ย.9, under the 2013 city plan.
- Two building types: condominium and office.
- A map of Bangkok only. The user draws and edits plots of any shape.
- Two demo plots.
- One or more road edges. The user marks them and enters each width.
- The setback and height limit of every marked road.
- Parking in the lower floors of each design. It counts in floor area and height.
- These rules:
  - floor area ratio
  - open space, including the planted share
  - road and boundary setbacks
  - height limit from the road
  - high-rise and extra-large thresholds
  - frontage and access conditions
  - required number of parking spaces
  - the road or station condition for offices
- A 3D allowed space that follows the plot outline and visibly responds to each rule.
- Two passing designs with checklists. Floor areas add up.
- Real buildings and roads around the plot.
- Live updates, smooth operation on a normal laptop and a quality that you can show to a client.
- Visible assumptions and limits, and a "not legal advice" notice.

### Out of Scope (Non-Goals)

- Other zones, other cities and a world map.
- The draft city plan (4th revision).
- Other building types and mixed use.
- The extra height that the law allows for corner plots and plots between two roads. We apply the stricter limit.
- Floor area bonuses.
- Water-body setbacks, corner splays and area-specific height controls.
- Environmental assessment.
- The special height rule for roads 80 m or wider.
- Unit layouts, floor plans, architectural details and revenue estimates. (Changed on 18 Dec 2026: the tool now gives a construction cost range and a number of homes.)
- Official parcel lookup, accounts, save, share and export functions. (Added on 18 Dec 2026: a search for open ground. It is not a parcel lookup.)
- The podium-and-tower design (only if time allows).

## Edge Cases & Constraints

### Plot and input

| Case | Behaviour of the tool |
|---|---|
| Plot partly outside ย.9 | Keeps the drawing. Says that the plot crosses the zone boundary. Shows no results. |
| Plot fully outside ย.9 | Keeps the drawing. Says so. Offers a move to the nearest ย.9 area. |
| Lines that cross, or a very small plot | Explains the problem. |
| Plot too small or thin for two designs | Says which rule prevents them. |
| Parts too narrow to build on (under 8 m) | Excludes them and says so. |
| No road edge or width | Asks for it before it shows results. |
| Plot faces two or more roads | Applies every marked road. Says that it does not use the corner height allowance. |
| Area ย.9-4 | Says that official map data (FAR 6) disagrees with the law (FAR 7). |
| Road 80 m or wider | Says that it does not apply the special rule. |

### Constraints

- The tool must run in a browser, with a public link and no sign-in.
- Deadline: **Thu 10 Dec 2026, 14:32 IST**. The target submission time is 11:30.
- The demo plot outlines are examples, not legal parcels.
- We read only the relevant parts of the legal texts.
- Our copy of the Bangkok ordinance is not official.

## Risks & Fallback Solutions

| Risk | Fallback or mitigation |
|---|---|
| **Accuracy:** we read a rule incorrectly | Show clause references. Compare height and setback clauses with the Thai text. If unsure, apply the stricter reading and label it. |
| **Accuracy:** irregular shapes give wrong results | Check finished designs independently. If mixed setbacks fail, apply the largest setback on all edges. Show no number if it is doubtful. |
| **Trust:** the user thinks that a result is an approval | Label results as early feasibility. Show the assumptions next to the results. |
| **Adoption:** the user does not know how to start or what limits the plot | Open on a demo plot. Guide the steps. Name the limit rule in plain language. |
| **Data:** the road width is unknown or incorrect | The user enters it. Show it clearly. Explain the thresholds at 10 m, 16 m and 18 m. |
| **Data:** some buildings have no height | Use a default height and label it. |
| **Dependency:** the surroundings do not load | Demo plots use saved data. For other plots, keep all results and offer a retry. |
| **Dependency:** the government zone service is not available | The tool contains the zone shapes. |
| **Delivery:** not enough time | Remove the podium design, then the tower, then the automatic station distance. The yes/no switch stays. |

## Success Criteria

**Accuracy**
- The result for a rectangular test plot agrees with a manual calculation.
- No passing design goes outside its plot or breaks a setback, height or area limit.
- This is also true for both demo plots and unusual shapes.
- The sum of the floor areas agrees with the stated total.

**Experience**
- A new user gets a result from a demo plot in less than 30 seconds.
- The results update in less than 1 second after a change.
- Each failed check names its rule and its reason.
- The 3D view stays smooth on a normal laptop.

**Delivery**
- The live link meets all requirements of the brief.
- We submit before the deadline.

## Open Questions

| # | Question | Answer |
|---|---|---|
| 1 | What is the minimum width that we can build on? | Approved: 8 m, editable. |
| 2 | What are the floor-to-floor heights? | Approved: condo 3.0 m, office 3.8 m, parking 3.0 m. The legal minimums for condo and office are 2.6 m and 3.0 m. |
| 3 | Does the parking area count in the calculation of the number of spaces? | Not verified. Assume yes (more parking). Area per space: 30 m², editable. |
| 4 | How do we count condo units for parking? | Approved: one switch for units of 60 m² or larger. Count = area without parking ÷ 60. |
| 5 | Does the office 10,000 m² condition use total floor area? | Approved: yes, with parking floors (stricter). |
| 6 | Is station distance automatic or a user switch? | Approved: a switch with the default "no". Automatic only if time allows. |
| 7 | Do the demo plots have the road access that we assume? | The map data shows roads at the marked edges. Not checked on site. Widths are assumptions. |
| 8 | Did later amendments change the 2001 Bangkok ordinance, for example for parking? | Not verified. If we cannot check, state the version that we use. |
