# Spec: behaviour, approach and rules

[DESIGN.md](DESIGN.md) gives the layout, the states and the visual style.

## Map behaviour

- The map shows Bangkok only. It opens on the main demo plot.
- The ย.9 areas are shaded.
- Buttons load the demo plots.
- The user can draw anywhere in Bangkok.
- The tool shows results only if the **whole** plot is inside ย.9.
- If the plot is partly inside, the tool says "crosses the zone boundary" and shows no results.
- If the plot is outside, the tool says "outside ย.9" and offers a move to the nearest ย.9 area.

## Building types

The tool covers condominium and office. Their limits are in [Rules](#rules-zone-ย9-condominium-and-office).

Station distance is first a yes/no switch, with the default "no". We make it automatic from OSM only if time allows.

## Demo plots (`constants/data/demo-plots.geojson`)

Both plots are inside ย.9 on the official 2013 land use layer of the city. The outlines come from OpenStreetMap. They are examples, not legal parcels.

| Plot | Shape | Area | What it tests |
|---|---|---|---|
| A, ย.9-30, Charoen Rat soi (main) | irregular with a notch, tagged brownfield | about 3,900 m² | FAR allows about 27,300 m². A road under 10 m prevents 23 m+ and 10,000 m²+. |
| C, ย.9-10, near Sutthisan Road | L-shape with a thin neck | about 2,900 m² | The 12 m frontage rule and setbacks on a narrow arm. The map data shows a road at the end of the arm. |

OSM does not give road widths here. The user enters them.

## Roads

- The user marks each edge that faces a road, and gives each road a width.
- The setback and height limit of every road apply.
- The tool does not use the corner and two-road height allowance (MR55 cl. 45, 46).
- Thus the results are stricter than the law.

## Parking

Parking uses the lower floors of each design. It counts in floor area and height.

The 2013 plan counts all floors in FAR. We found only one parking exemption, for extra public parking near certain stations.

- Calculate the number of spaces from BMA cl. 83–85.
- Use 30 m² for each space, including aisles (assumption, editable).
- Until we verify it, count the parking area in the calculation of the number of spaces. This gives more parking.
- Show total floor area and usable area after parking separately.
- A parking floor is 3.0 m high (approved assumption).
- With units of 60 m² or larger and no unit mix, the unit count is the area without parking ÷ 60 (approved assumption, highest possible count).
- With a unit mix, calculate the number of homes of each size from the saleable area. Each home of 60 m² or more needs 1 space. (Added on 18 Dec 2026.)
- For an office, the office room area is the area without parking × the office share (75%, assumption, editable). (Added on 18 Dec 2026.)

## Zone data (`constants/data/yor9-zones.geojson`)

The file has 31 polygons from the BMA planning portal (`cpudgiportal.bangkok.go.th`, GI_Platform layer 13). The tool contains the file, so it does not depend on that server.

The layer lists ย.9-4 with FAR 6 / OSR 5. The legal text says 7 / 4.5. The tool uses the figures from the law and flags that area.

## Plot search (`constants/data/open-ground.bin`)

`scripts/open-ground.mjs` makes this file. The browser loads it at the first search.

1. Divide zone ย.9 into squares of 2 m.
2. Remove the squares with a building, a road, a railway, water, a park, a school, a hospital or a temple.
3. Keep the public road lines near the squares that are left.
4. At a search, put a rectangle of the requested size along each road, at steps of 4 m.
5. Keep a rectangle only if all its squares are free.

OpenStreetMap alone has about 36% of the buildings in the combined data. In the first test, most matches were on roofs. Overture Maps adds the buildings of Google and Microsoft.

Overture deletes a release after 60 days, so the project keeps its own file. To update the file, run:

```bash
npm i --no-save pmtiles@4.5.0
node scripts/open-ground.mjs 2026-12-16.0   # an Overture release
```

## Stack

[TECH.md](TECH.md) gives the tech choices, the performance targets and the measurement method.

## How the allowed space is worked out

1. Convert the plot to local metres.
2. For each floor, take the height `h` of its top.
3. Start with the plot. Remove a strip along each boundary edge. The strip is as wide as the setback of that edge at `h`.
4. For **each** road, keep only the points at a minimum of `h/2` from its far side.
5. The remaining shape is the floor polygon. The stacked floors are the allowed space.

The floor areas are the polygon areas, so the totals always add up.

A building of 23 m or more, or 10,000 m² or more, gets different setbacks for the **whole** building. Thus calculate the two cases separately.

## Designs

**Always show at least two designs that pass every check.**

- **Maximum area:** the most floor space that the rules allow.
- **More open space:** a smaller footprint with more garden: 60% of the Maximum area footprint.
- **Tower (extra):** 6 m setbacks on all sides, a height of 23 m or more and a footprint of 35% of the plot or less. It needs a road of 10 m or more.
  - If it fails, show it with the reason.
  - It does not count towards the two.
- **Podium and tower:** only if time allows.

If a plot is too small or thin for two passing designs, say so and name the rule that prevents them.

A design uses a floor of 150 m² or more, and 400 m² or more in a tall building (assumption added in the build).

For each design, the tool searches floor counts and footprints for the maximum floor area that passes every check. The tool calculates the checklist from the final geometry. It does not assume that the generator is correct.

## Risks and fallbacks

The main result (rules, allowed space, designs, checklist) must never depend on a fragile part.

### 1. Irregular shapes break the geometry

**Prevent**
- For each boundary edge, remove all points inside its setback, with round ends.
- Make the checklist measure the finished floors without the cut code.
- Write the tests first: a manually calculated rectangle, both demo plots and random shapes.
- Accept floors that split into several pieces.
- Reject lines that cross, and very small plots, with a plain message.
- Remove parts narrower than 8 m (approved assumption, not law; editable).

**Fallback** (if shape tests still fail by Tue 23:00)
- Use the largest setback on every edge. This is stricter than the law, never less strict. Label it.
- If a shape still fails, show "cannot calculate this outline". Never show a doubtful number.

### 2. Surroundings do not load

Overpass returned error 502 many times during research.

**Prevent**
- Save the buildings and roads of both demo plots in the repo.
- Calculate first. Add the surroundings when they arrive.
- Result of the test: the vector tiles of the base map have buildings with heights and roads. The tool uses them.

**Fallback**
- Overpass is not used.
- If the load fails, keep all results, say that the surroundings are not available and offer a retry.
- If a building has no height, use a default and label it.

### 3. We read a rule incorrectly

The tests prove only that the code agrees with our reading.

**Prevent**
- Show the clause next to each rule.
- Keep every figure in one rules file.
- Compare height and setback clauses with the Thai text before you code them.

**Fallback**
- If a reading stays uncertain, use the stricter one.
- Mark it "assumption" in the tool and list it in the write-up.
- This now applies to later BMA amendments and to the parking area in the count of spaces.

### 4. Not enough time

**Prevent**
- Deploy early (Tue night) and keep the live link in operation.

**Fallback:** remove in this order:
1. The podium and tower design.
2. The tower design.
3. The automatic station distance (the yes/no switch stays).

Never remove accuracy, the two passing designs, the two building types or the real surroundings of the demo plots.

**Hard stops:**
- Add no new features after Wed 21:00.
- Submit by Thu 11:30. Submit again if you improve the result.

### 5. Government zone data is incorrect or not available

- The repo contains the zone shapes.
- The figures come from the legal text. The tool flags ย.9-4 because the layer disagrees.

## Order of work

[PLAN.md](PLAN.md) gives the phases, tasks and schedule.

## Rules: zone ย.9, condominium and office

We did this research on 8 Dec 2026. It is not legal advice. Clause numbers refer to the Thai texts.

### Which city plan

The tool uses the **2013 plan (กฎกระทรวง ผังเมืองรวมกรุงเทพมหานคร พ.ศ. 2556)**.

The 4th revision is still a draft. On 10 Nov 2026 it was at stage 11 of 18, and it is expected towards the end of 2027.

The draft changes zone numbers and values. Thus many recent articles quote figures that are **not in force**.

### Zone ย.9 (2013 plan, clause 16)

This is a high-density residential zone in the inner city, with mass transit. It is brown on the map.

| Rule | Value |
|---|---|
| FAR | total floor area ≤ **7 ×** plot area |
| OSR | open space ≥ **4.5% of total floor area** (not of plot area) |
| Permeable planting | ≥ **50% of the open space**. The checklist passes or fails it from an estimate: the open space without a 6 m car way and the fire road. |
| OSR minimum | never less than the building control minimum for open space |
| Multi-unit residential | not in the prohibited list of clause 16 |
| Office with business area over 10,000 m² | only on a road with right of way ≥ 16 m, or within 500 m of a mass transit station (cl. 16(10)) |

FAR counts all floors of all buildings. OSR is the uncovered open space divided by the same total (cl. 4).

### Open space (building control)

| Source | Rule |
|---|---|
| BMA ordinance 2001, cl. 52(1) | residential: ≥ 30% of **plot area** |
| MR55 cl. 33(1) | residential: ≥ 30% of the **largest floor area** |
| MR33 cl. 6(1) (high-rise / extra-large) | residential: ≥ 30% of **plot area** |

**Condo: required open space = max(4.5% × floor area, 30% × plot area, 30% × largest floor).**

**Office: max(4.5% × floor area, 10% × plot area, 10% × largest floor)** (BMA cl. 52(2), MR55 cl. 33(2), MR33 cl. 6(2)).

It is our reading that the strictest of the three applies.

### Road setback (BMA cl. 50, MR55 cl. 41)

This applies to buildings of more than 2 storeys or 8 m.

| Road width W | Setback |
|---|---|
| under 10 m | 6 m from the road **centreline** |
| 10 to 20 m | W/10 from the road boundary |
| over 20 m | 2 m from the road boundary |

### Height from the road (BMA cl. 49, MR55 cl. 44)

At every point: **height ≤ 2 × horizontal distance to the far side of the nearest public road**. Measure the distance perpendicular to the road. This gives a sloped allowed space.

- For two roads or a corner plot, the law lets the wider road control (MR55 cl. 45, 46, with 60 m limits).
- **We do not use this allowance.** Every marked road applies its setback and height limit, which is stricter.
- There is an exception for roads 80 m or wider (BMA cl. 49).

### Side and rear boundaries

| Case | Minimum | Source |
|---|---|---|
| Openings or balcony, floors 1–2 and up to 9 m | 2 m | BMA cl. 54 |
| Openings or balcony, floor 3 and higher, or above 9 m | 3 m | BMA cl. 54 |
| All sides, building up to 15 m | 1 m | BMA cl. 55 |
| All sides, building over 15 m | 2 m | BMA cl. 55 |
| High-rise or extra-large, all sides, also below ground | **6 m** from other land or road | MR33 cl. 4 |

The Thai text of cl. 54 applies to each floor, not to the whole building (checked 8 Dec 2026).

MR55 cl. 50 lets blank walls be nearer to a boundary than BMA cl. 55 does. We apply BMA.

### Size thresholds that change the rules

- **High-rise:** height of 23 m or more (to the roof deck).
- **Extra-large:** 10,000 m² or more.
- **Large building:** over 2,000 m², or 15 m or taller with over 1,000 m² (MR55 cl. 1). This changes parking.

A high-rise or extra-large building also has these requirements:

| Rule | Source |
|---|---|
| Total floor area up to 30,000 m²: ≥ 12 m frontage on a road with right of way ≥ **10 m** | MR33 cl. 2 |
| Over 30,000 m²: ≥ 12 m frontage on a road ≥ **18 m** | MR33 cl. 2 |
| That road keeps the width until it joins another road of the same minimum | MR33 cl. 2 |
| 12 m wide clear access from road to building | MR33 cl. 2 |
| 6 m clear fire road on all sides | MR33 cl. 3 |
| FAR ≤ 10 (the ย.9 value of 7 is stricter) | MR33 cl. 5 |

Thus a road narrower than 10 m keeps the building below 23 m **and** below 10,000 m².

### Other

- Building on a road (BMA cl. 53):
  - The frontage side is longer than 1/8 of the building perimeter.
  - That side is within 20 m of the road.
- If a building does not meet cl. 53, it needs the front open space of cl. 52(6):
  - 6 m deep, or 12 m for more than 3 floors
  - along 1/6 of the building perimeter
  - with a 6 m way to the road
- Parking (BMA cl. 83–86):
  - Each condo unit of 60 m² or more needs 1 space.
  - An office needs 1 space per 60 m².
  - A large building needs the larger of the use-based count and 1 space per 120 m².
  - A bay is 2.4 × 5 m.
- Parking floors count in FAR and height. The only exemption that we found in the plan is for extra public parking near certain stations.
- We assume 30 m² per space, including aisles. We also assume that parking area counts in the calculation of the number of spaces.
- The minimum unit is 20 m² (MR55 cl. 19).
- A residential floor is at least 2.6 m high (cl. 22).
- A corridor is at least 1.5 m wide (cl. 21).

### Out of scope (state this in the tool)

- The FAR bonus of up to 20% for public benefit (2013 plan).
- Water-body setbacks (MR55 cl. 42), corner splays, area-specific height controls and EIA.

### Still to verify

1. Done: we checked the demo plots against the official layer (see Demo plots above). That layer lists ย.9-4 as FAR 6 / OSR 5, unlike the legal text.
2. Amendments to the BMA ordinance since 2001, for example for parking. Our copy is from bsa.or.th, not from the gazette.
3. If parking area counts in the calculation of the number of spaces.
4. Decided: the user enters the width (right of way) of each road.
5. The 2013 regulation says that it is valid for five years (cl. 1). We understand that the 2019 Town and Country Planning Act keeps it in force (from memory, check).

### Check against the texts (8 Dec 2026)

We read the clauses again in the Thai text of the copies below.

| Rule in the tool | Result |
|---|---|
| ย.9: FAR 7:1; open space ratio at least 4.5% of total floor area | Agrees (2013 plan cl. 16) |
| ย.9: at least 50% of the open space is ground that lets water through, for planting | Agrees (cl. 16(2)). The text says "the open space". Our reading: the open space of the ratio. |
| Office over 10,000 m²: road of 16 m or more, or a station within 500 m | Agrees (cl. 16(10)) |
| High-rise 23 m; extra-large 10,000 m² of all floors or of one floor | Agrees (MR33 cl. 1) |
| 12 m frontage on a 10 m road (18 m road above 30,000 m²); 12 m access; 6 m fire road; 6 m from other land or road; FAR 10; open space 30% residential, 10% other | Agrees (MR33 cl. 2–6). Not checked by the tool: the road must keep its width up to the next road of that width. |
| Height at most 2 × the distance to the far side of the nearest road | Agrees (BMA cl. 49, MR55 cl. 44) |
| Road setback: under 10 m, 6 m from the centreline; 10–20 m, W/10; over 20 m, 2 m | Agrees (BMA cl. 50) |
| Open space 30% of the plot (residential) and of the largest floor | Agrees (BMA cl. 52(1), MR55 cl. 33(1)) |
| Side setback by floor: 2 m to floor 2 or 9 m, 3 m above | Agrees (BMA cl. 54) |
| Condo parking 1 per unit for units of 60 m² or more; office 1 per 60 m²; large building 1 per 120 m², the larger count applies; bay 2.4 × 5 m | Agrees (BMA cl. 83–86) |
| Large building: over 2,000 m², or 15 m or more with over 1,000 m² | Agrees (MR55 definitions) |

**Difference found and changed:** for an office, cl. 83 counts only the office room area, without toilets, lifts and similar rooms. The tool counted the total floor area, with parking. Since 8 Dec 2026 the tool counts the area without parking floors, and no office spaces under 300 m² of office area. At that date it still included toilets and lifts. Since 18 Dec 2026 the tool uses an editable share of the floor area for the office rooms (75%, assumption).

**Reasons in the story:** the law states the reason only for the ย.9 purpose (cl. 16), the fire truck access (MR33 cl. 2–3) and the permeable ground (cl. 16). The UI labels all other reasons as our explanation.

### Sources

- 2013 plan: https://download.asa.or.th/03media/04law/cpa/mr56-bma-full.pdf (we read the definitions, the ย.9 clause and the bonus clause)
- MR55: https://download.asa.or.th/03media/04law/cba/mr/mr43-55-upd68.pdf
- MR33: https://download.asa.or.th/03media/04law/cba/mr/mr35-33-upd69.pdf (we read cl. 1–6)
- BMA building control ordinance 2001: copy on https://bsa.or.th (we read the relevant clauses)
- Draft plan status: https://nationthailand.com/business/property/40073336
