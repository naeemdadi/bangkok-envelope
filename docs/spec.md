# Build spec: ย.10 envelope and concept tool

What the tool does, how each rule becomes geometry, how designs are generated and what the checklist checks. Rule sources and their reasoning live in [research/bangkok-rules.md](../research/bangkok-rules.md). This file is about turning them into code.

## Scope

- **One zone done properly:** ย.10 (BCP 2556 clause 17), all 13 areas. A plot outside ย.10 is shown with its zone and a "not supported" state. No numbers are guessed for other zones.
- **Five building types:** condo, apartment for rent, hotel, office, retail.
- **Everything runs in the browser.** No backend. Every input change recomputes rules, envelope, designs and checklists in the same frame (drags are throttled to animation frames).

## Inputs

| Input | How the user gives it | Default |
|---|---|---|
| Plot | Draw a polygon on the map. Vertices stay draggable | None |
| Zone | Looked up from the plot centroid. A warning shows if any plot vertex is in another zone or the plot is within 5 m of a zone edge | Auto |
| Frontage road(s) | Click the plot edge(s) that face a public road. Suggested from the nearest OSM road within 15 m of each edge | Suggested edges |
| Road right-of-way width | Number per frontage edge | BMA planned width if a planned road matches, else by OSM class: primary 30 m, secondary 20 m, tertiary 12 m, residential 8 m, service 6 m. Shown as "estimated: confirm" until edited |
| Building type | One of five | Condo |
| Type details | Condo / apartment: average unit size (m²). Hotel: average key size (m²) and lobby share. Office, retail: net-to-gross ratio | Condo 45 m², apartment 35 m², hotel 40 m² and 5% lobby, office 0.75, retail 0.70 |
| Onward road confirmation | Checkbox per clause 36 tier: "this road keeps its width to a road of at least X m within Y m" | Unchecked (the check shows "needs confirmation") |

Station distance is computed, not entered: shortest distance from the plot to any BTS, MRT or Airport Rail Link platform (OSM `railway=platform`), falling back to the station node with a note.

## Coordinate frame

All geometry is computed in metres in a local frame: an equirectangular projection centred on the plot centroid. Error is under 1 cm over 500 m, far below the 2 m zone-edge tolerance. Results convert back to lon/lat for the map.

## Rules to numbers

Let `A` = plot area, `T` = building type, `R` = residential flag (condo, apartment, hotel: see the hotel decision in the research notes).

| Quantity | Formula | Source |
|---|---|---|
| Max floor area | `GFA_max = 8 × A` | BCP 17 |
| Open space from the plan | `OSR_min = 0.04 × GFA` (of the actual design), at least half of it planted permeable ground | BCP 17 |
| Open space from building law | `0.30 × A` if R, else `0.10 × A` | BMA 52(1), 52(2) |
| Open space vs largest floor | `≥ 0.30 × largest floor` if R, else `0.10 ×` | MR 55 clause 33 |
| High-rise | height ≥ 23 m | MR 33 |
| Extra-large | ≥ 10,000 m² in total or on any one floor | MR 33 |
| "MR 33 class" | high-rise **or** extra-large: triggers the access, fire-lane and FAR 10 rules | MR 33 clauses 2, 3, 5 |
| Large building | > 2,000 m² (or ≥ 15 m tall and > 1,000 m²) | MR 7 clause 1, BMA definitions |
| Parking | see the research notes: max of MR 7, BMA 84 and the 1 per 120 m² large-building floor | MR 7 clause 3(1), BMA 84, 85 |

Open space counted = plot area minus building footprint at ground, minus areas roofed over. Ramps and driveways count as open (uncovered) but not as planted.

## Envelope geometry

The envelope is the 3D volume a building must stay inside. Built in three steps.

### 1. Buildable footprint (2D)

Start from the plot polygon. Subtract a band along each edge, with the band width depending on the edge type and the building class:

| Edge | Not MR 33 class | MR 33 class (high-rise or extra-large) | Source |
|---|---|---|---|
| Road edge, road < 6 m | max(3 m from centreline, 6 m from centreline if over 2 storeys or 8 m) | 6 m from centreline and at least 6 m from the plot line (fire lane) | BMA 50, MR 33 clause 3 |
| Road edge, 6 to < 10 m | 6 m from centreline (if over 2 storeys or 8 m) | same, at least 6 m from the plot line | BMA 50(1), MR 55 41, MR 33 clause 3 |
| Road edge, 10 to 20 m | width / 10 from the plot line | max(width / 10, 6 m) | BMA 50(2), MR 33 clause 3 |
| Road edge, > 20 m | 2 m | 6 m | BMA 50(3), MR 33 clause 3 |
| Other edge | 2 m (≤ 9 m tall) or 3 m (above) for walls with openings; 1 m / 2 m clear space minimum | 6 m (fire lane) | BMA 54, 55, MR 55 50, MR 33 clause 3 |
| Planned road reserve | Excluded entirely: the reserve line becomes the road boundary | same | BCP 45 |

"From centreline" converts to a plot-line distance of `max(0, d − width / 2)`.

Implementation: `buildable = plot − ⋃ band(edge_i, s_i)`. Here `band` is the edge buffered by `s_i` with flat ends. This works for concave plots and gives different distances per edge. Both footprints are computed because the rules differ; each design uses the one matching its class. The fire lane is read as 6 m of clear ground inside the plot on every side. MR 33 clause 3 allows it inside setback zones. It therefore overlaps the road setback rather than adding to it.

**Corner splay (BMA 51):** if two frontage edges meet at less than 135° and either road is 3 to 8 m wide, cut a 4 m chamfer at that corner first.

**Front open space (BMA 52(6), 53):** buildings over 3 storeys need a 12 m deep front open space unless clause 53 applies. Clause 53: the road-facing side is longer than 1/8 of the building perimeter and within 20 m of the road. It depends on the design rather than the plot. That makes it a design check. The envelope shows the 20 m line from the road as a guide.

### 2. Height ceiling

For any point `p` on the footprint: `h_max(p) = 2 × dist(p, far road line)`, where the far road line is the frontage edge offset outward by the road width. Distance is perpendicular to that line.

Which road controls (MR 55 44 to 46, BMA 49):
- **One frontage road:** that road.
- **Several frontage roads:** the nearest road by default. If two unequal roads lie on opposite sides within 60 m of each other (45) the wider road controls. If they meet at a corner (46) the wider road controls and a design check is added: building length along the narrower road ≤ 60 m.
- **No frontage road:** the tool refuses to build an envelope and says why (a plot needs road access).

Because distance to a line is linear inside a half-plane, the ceiling is a plane sloping up at 2:1 away from the controlling road. The envelope top is that plane clipped to the footprint. With one controlling road it is a single sloped face; the mesh is the footprint prism with each top vertex lifted to `h_max(vertex)`.

### 3. Floor area cap

The envelope also shows `GFA_max` as a "FAR budget" bar. The volume is usually far larger than the floor area allowed. The generators therefore fill only part of it.

## Concept generators

Each generator takes the context (envelope, type, rules) and returns a design: a list of masses (footprint polygon, base height, top height, use), floor counts, totals and its own checklist. Floor-to-floor heights: residential 3.0 m, hotel 3.2 m, office 4.0 m, retail 4.5 m, podium parking 3.0 m, ground floor 4.5 m.

Parking area estimate: 30 m² per space including aisles and ramps. Basement first (it does not count toward open space or height). Above-ground parking counts toward FAR and is placed in a podium.

**A. Podium and slab tower.** A podium up to 4 floors fills the high-rise buildable footprint minus the open space needed. A slab tower above it runs parallel to the controlling road, 18 to 22 m deep, length chosen to hit the target floor plate. Floors stop when either `GFA_max` is used up or the next floor would break the height plane at any vertex.

**B. Point tower, maximum open ground.** No podium. A compact tower (aspect ratio ≤ 1.5) placed as far from the controlling road as the buildable footprint allows. That gives the height plane the most room for floors. All parking in basements. Good open space numbers, tallest result.

**C. Below MR 33.** Stays under 23 m (7 floors residential) **and** under 10,000 m². None of the MR 33 rules apply and the smaller setbacks are used. Usually uses less than the full FAR. This is the design that still passes when the plot fails the MR 33 access rules (for example on a soi under 10 m wide).

Each generator finds its footprint by searching for the largest rectangle of the required depth inside the buildable polygon. The search rotates the polygon into the controlling road's frame, rasterises it at 0.5 m and uses the maximal-rectangle histogram method. If no rectangle fits, the generator returns "does not fit" with the reason instead of a broken design.

## Checklist

Every design gets every applicable item with a status: **pass**, **fail** or **needs confirmation** (an input we can't verify, such as the onward road). Each item shows the computed value, the limit and the clause.

| Check | Rule | Clause |
|---|---|---|
| Zone | Plot is in ย.10 (warning within 5 m of an edge) | BCP 7, 17 |
| Use allowed | Type and size within clause 17 limits (hotel rooms, office and retail area thresholds against road width or station distance) | BCP 17, 36, 37 |
| Onward road | Clause 36 frontage length and onward-road condition, when a road-width exception is used | BCP 36 |
| FAR | GFA ≤ 8 × A | BCP 17 |
| Plan open space | Open ground ≥ 4% of GFA, planted ≥ half of that | BCP 17 |
| Building-law open space | ≥ 30% / 10% of plot and ≥ 30% / 10% of the largest floor | BMA 52, MR 55 33 |
| Road setback | Every mass outside its road band | BMA 50, MR 55 41 |
| Front open space | 12 m front space or the clause 53 exemption | BMA 52(6), 53 |
| Height plane | Every mass vertex below `h_max` | MR 55 44 to 46, BMA 49 |
| Corner length | Length along the narrower road ≤ 60 m (corner plots) | MR 55 46 |
| Boundary distances | Low-rise: 2 m / 3 m openings, 1 m / 2 m clear | BMA 54, 55 |
| MR 33 access | Frontage ≥ 12 m on a road with ≥ 10 m right-of-way (≥ 18 m above 30,000 m²). The width must continue all the way to another road of the same width: shown as "needs confirmation" with the Soi Ruam Rudee case (Supreme Administrative Court 1180/2558) as the reason | MR 33 clause 2 |
| Fire lane | 6 m clear road surface around the building | MR 33 clause 3 |
| MR 33 FAR | GFA ≤ 10 × A (never binds in ย.10, shown for completeness) | MR 33 clause 5 |
| Parking | Spaces provided ≥ required | MR 7 3(1), BMA 84 |
| Car park access | 15+ spaces need the frontage road ≥ 6 m | BMA 90 |
| Planned road | Plot crossed by a planned road reserve: reserve excluded, flagged | BCP 45 |

## Data the app ships

All static files, prepared by scripts in `scripts/data/`:

- `zones.geojson`: ย.10 areas and their neighbouring zones (for edge warnings and context colours).
- `planned-roads.geojson`: BMA planned roads with right-of-way widths.
- `buildings/<area>.json`: context buildings per ย.10 area with blended heights, coordinates rounded to 6 decimals.
- `roads.geojson`: OSM roads within 300 m of ย.10 with class (for frontage suggestions).
- `platforms.geojson`: BTS, MRT and Airport Rail Link platforms and stations.

## App layout

- **Left panel:** inputs (type, type details, frontage roads and widths).
- **Centre:** map with plot drawing on top of a 3D view of the real site (context buildings extruded to their heights, the envelope as a translucent volume, the selected design as solid masses).
- **Right panel:** rules that apply (numbers and clauses), design cards A, B and C with key numbers plus the selected design's checklist.
- Toggle between "envelope" and each design in 3D. URL holds the state so a plot can be shared.

## Tech

TypeScript, React, Vite. MapLibre GL JS for the map, with context buildings as fill-extrusion layers and the envelope and designs as a three.js custom layer (fill-extrusion can't draw the sloped roof). Terra Draw for plot drawing and editing. Polygon clipping and buffering with a small geometry module on top of a tested clipping library. Versions get pinned at scaffold time from `@latest`, then checked with `npm outdated`.

Tests: Vitest unit tests for the rules engine, envelope and generators against hand-worked plots (a 40 × 60 m plot on a 8 m soi, the same on a 20 m road, a corner plot, a concave plot). One Playwright journey: draw a plot, pick a road, switch type, see the checklist change.

## Hand-worked check (for tests)

Plot 40 m × 60 m (2,400 m²), long side on a 20 m road, condo:
- `GFA_max` = 19,200 m². At full FAR it is extra-large (≥ 10,000 m²). MR 33 applies whatever the height.
- MR 33 access: 40 m frontage on a 20 m road passes. Total floor area is ≤ 30,000 m² and the 10 m road tier applies.
- Road setback: max(20 / 10, 6) = 6 m. Other sides 6 m. Buildable high-rise footprint: 28 × 48 m = 1,344 m².
- Height plane at the front of the buildable area: 2 × (20 + 6) = 52 m. At the back: 2 × (20 + 34) = 108 m.
- Building-law open space: 30% × 2,400 = 720 m². Plan open space at full FAR: 4% × 19,200 = 768 m² (384 m² planted). So the plan binds: footprint at ground ≤ 1,632 m², which the 1,344 m² buildable area already satisfies.
- Parking at 45 m² units, 0.8 net-to-gross: about 341 units. Units under 60 m² don't trigger the per-unit rate. The large-building floor applies instead: 19,200 / 120 = 160 spaces, about 4,800 m² of parking.
