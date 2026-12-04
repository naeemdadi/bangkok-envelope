# Bangkok building rules: research notes

Working notes for the plot feasibility tool. Every number below was read from the primary text unless marked otherwise.

## Sources

| Short name | What it is | Where we got it |
|---|---|---|
| BCP 2556 | กฎกระทรวงให้ใช้บังคับผังเมืองรวมกรุงเทพมหานคร พ.ศ. 2556 (Bangkok Comprehensive Plan), ราชกิจจานุเบกษา เล่ม 130 ตอนที่ 41 ก, 16 May 2013. Erratum in เล่ม 130 ตอนที่ 91 ก, 9 Oct 2013 rewrites the clause 36 wording | Full Gazette text hosted by the Association of Siamese Architects: https://download.asa.or.th/03media/04law/cpa/mr56-bma.pdf |
| MR 55 | กฎกระทรวง ฉบับที่ 55 (พ.ศ. 2543) under the Building Control Act 2522, amended by MR 58 (2546), MR 61 (2550), MR 66 and MR 68 (2563). Gazette เล่ม 117 ตอนที่ 75 ก, 7 Aug 2000 | ASA consolidation to MR 68 (`mr43-55-upd68`), checked against the yotathai.com copy and the MR 58, 61, 66 and 68 Gazette texts |
| MR 33 | กฎกระทรวง ฉบับที่ 33 (พ.ศ. 2535), high-rise and extra-large buildings, amended by MR 42, MR 50 and MR 69 (2564) | ASA consolidation to MR 69 (`mr35-33-upd69`). Clauses 1 to 3 also match the verbatim quote in a Bangkok Metropolitan Council report (bmc.go.th 48_2562.pdf). MR 69 only changed fire and lift clauses |
| Hotel MR 2566 | กฎกระทรวงกำหนดลักษณะและระบบความปลอดภัยของอาคารที่ใช้ประกอบธุรกิจโรงแรม พ.ศ. 2566, เล่ม 140 ตอนที่ 52 ก, 30 Aug 2023 | Gazette text via ASA (`mr66-70e`) |
| MR 7 | กฎกระทรวง ฉบับที่ 7 (พ.ศ. 2517), parking, consolidated to MR 64 (2555) | ASA consolidation (`mr55-64`) |
| BMA overlays | Bangkok ordinances under Building Control Act s.9 (and one ministerial regulation under s.8) that ban some building types near named roads, the river and monuments | Gazette scans from the Bangkok Metropolitan Council ordinance list (bmc.go.th), read visually. See "Site-specific overlays" |
| Parliament overlay | กฎกระทรวง กำหนดบริเวณห้ามก่อสร้าง ... เขตบางซื่อ และเขตดุสิต พ.ศ. 2560 | Gazette เล่ม 134 ตอนที่ 25 ก, 28 Feb 2017 (REIC copy) |
| BMA 2544 | ข้อบัญญัติกรุงเทพมหานคร เรื่อง ควบคุมอาคาร พ.ศ. 2544 (Bangkok Building Control Ordinance), ราชกิจจานุเบกษา เล่ม 118 ตอนพิเศษ 75 ง, 3 Aug 2001 (pp. 53 to 56 hold clauses 48 to 56) | Primary: Gazette scan hosted by the Office of the Information Commission, https://infocenter.oic.go.th/FILEWEB/CABINFOCENTER9/DRAWER037/GENERAL/DATA0000/00000555.PDF (image only, read visually). Text: mirror of the BMA compilation from electricalroomthailand.com. Clauses 48 to 56 checked word for word against the scan. bangkok.go.th itself blocks us (Cloudflare) |

## Verification status (2026-12-04)

Every rule the tool applies, where it comes from and what it was checked against.

| Rule | Primary text | Cross-check | Status |
|---|---|---|---|
| ย.10 FAR 8, OSR 4%, half the open space planted | BCP 2556 clause 17 | DPT summary on landsmaps.dol.go.th; TU feasibility thesis on a Sukhumvit 39 plot (FAR 8, OSR 4%) | Confirmed |
| FAR and OSR definitions | BCP clause 4 | MR 33 clause 5 uses the same FAR wording | Confirmed |
| Use limits for hotels, offices and retail | BCP clause 17 | Plan's own commerce definition (clause 4) | Confirmed. Thresholds are on operating area |
| Road tiers and station distance | BCP clauses 36 and 37 | 2013 erratum | Wording confirmed. Depth reading of clause 36 is ours |
| Road setbacks, height plane, wider-road rules | MR 55 clauses 41, 44 to 46 | BMA 2544 clauses 49 and 50 (same rules); MR 68 adds rooftop exclusions | Confirmed |
| Open space by type | MR 55 clause 33; MR 33 clause 6; BMA 2544 clause 52(1) | Hotel MR 2566 clauses 18 and 20 | Confirmed, hotel class settled |
| 6 m from boundaries and road, basements too | MR 33 clause 4 | MR 33 clause 3 (fire lane) and the Ruam Rudee court case | Confirmed |
| Access for high-rise and extra-large | MR 33 clause 2 | BMC report quotes it word for word; court case 1180/2558 | Confirmed |
| Front open space and openings near boundaries | BMA 2544 clauses 52 to 55 | Gazette scan vs text mirror, word for word | Confirmed |
| Parking | MR 7 (to MR 64) clause 3; BMA 2544 clauses 83 to 90 | The two agree on condo, office and retail rates | Confirmed |
| Overlays | Gazette scans of each ordinance | Geometry test against the 13 ย.10 polygons | Confirmed, one road match is "probable" |
| Plan in force | BCP 2556 | News on the 4th revision (deferred to 2027) | Confirmed |

## Which plan is in force

BCP 2556 (the 3rd revision) is still the law. The 4th revision finished its 90-day public display on 9 Nov 2026. News reports from late 2026 (Thansettakij, The Better, Plan4Bangkok) put enactment in 2027. No Gazette notice of it was found on 2026-12-04. We build on BCP 2556 and say so in the UI.

## Definitions (BCP 2556 clause 4)

- **FAR** (อัตราส่วนพื้นที่อาคารรวมต่อพื้นที่ดิน): total floor area of every floor of every building, divided by the plot area.
- **OSR** (อัตราส่วนของที่ว่างต่อพื้นที่อาคารรวม): uncovered open ground on the plot, divided by total floor area. It is a percentage of floor area, not of plot area. So the more you build, the more open ground you need.

## FAR and OSR by zone (BCP 2556 clauses 8 to 32)

| Zone | Colour / type | Clause | Max FAR | Min OSR (% of floor area) |
|---|---|---|---|---|
| ย.1 | Yellow, low-density residential | 8 | 1 | 40 |
| ย.2 | Yellow | 9 | 1.5 | 20 |
| ย.3 | Yellow | 10 | 2.5 | 12.5 |
| ย.4 | Yellow | 11 | 3 | 10 |
| ย.5 | Orange, medium-density residential | 12 | 4 | 7.5 |
| ย.6 | Orange | 13 | 4.5 | 6.5 |
| ย.7 | Orange | 14 | 5 | 6 |
| ย.8 | Brown, high-density residential | 15 | 6 | 5 |
| ย.9 | Brown | 16 | 7 | 4.5 |
| ย.10 | Brown | 17 | 8 | 4 |
| พ.1 | Red, commercial | 18 | 5 | 6 |
| พ.2 | Red | 19 | 6 | 5 |
| พ.3 | Red | 20 | 7 | 4.5 |
| พ.4 | Red | 21 | 8 | 4 |
| พ.5 | Red, CBD | 22 | 10 | 3 |
| อ.1 | Purple, industrial | 23 | 2 | 15 |
| อ.2 | Purple | 24 | 1.5 | 20 |
| อ.3 | Warehouse | 25 | 1 | 40 |
| ก.1 | Rural conservation | 26 | 0.5 | 100 |
| ก.2 | Rural conservation | 27 | 1 | 40 |
| ก.3 | Rural conservation | 28 | 0.5 | 100 |
| ก.4 | Rural / agricultural | 29 | 1 | 40 |
| ก.5 | Rural / agricultural | 30 | 1 | 40 |
| ศ.1 | Thai heritage conservation | 31 | 3 | 10 |
| ศ.2 | Thai heritage conservation | 32 | 4 | 7.5 |

To check before relying on them: the ย.2 (20%) and ย.3 (FAR 2.5) values differ from figures quoted in some secondary articles. We read them straight from the Gazette text, so the Gazette wins.

Rules attached to every zone's FAR and OSR:
- If a used plot is later subdivided, all resulting plots together still can't exceed the FAR or fall below the OSR.
- OSR can't fall below the Building Control Act's minimum uncovered open space (see MR 55 clause 33).
- **ย.9 and ย.10 (and other zones, check per zone): at least 50% of the required open space must be permeable ground for planting** (พื้นที่น้ำซึมผ่านได้เพื่อปลูกต้นไม้ไม่น้อยกว่าร้อยละห้าสิบของพื้นที่ว่าง).

## Condos (อาคารอยู่อาศัยรวม) by zone

- **ย.8 to ย.10:** the prohibited-use lists in clauses 15 to 17 put no size or road-width limit on residential buildings. The plan doesn't cap condo size here. The limits come from FAR, OSR and Building Control law.
- **ย.3 to ย.7:** condos above a size threshold are banned (ย.3 over 1,000 m², ย.4 over 2,000 m², ย.5 to ย.7 over 10,000 m²). There are road-width exceptions in some zones (to check per zone).
- **พ.1:** condos over 5,000 m² are prohibited.
- **พ.3 (clause 20):** condos over 5,000 m² are banned, except:
  - 5,000 to 10,000 m² on a public road with a right-of-way of at least 16 m, or within 500 m of a mass transit station
  - over 10,000 m² on a public road with a right-of-way of at least 30 m, or within 500 m of a mass transit station

## FAR bonus (BCP 2556 clauses 51 to 57)

| Clause | Bonus for | Cap |
|---|---|---|
| 52 | Low-income or below-market housing in the project | +20% FAR. Extra floor area ≤ 4 × the affordable housing area |
| 53 | Public open space or park on the plot (ย.8 to ย.10, พ.2 to พ.5, public buildings) | +20% FAR. Extra floor area ≤ 5 × the park area. Doesn't count toward OSR |
| 54 | Public parking within 500 m of listed rail stations (public buildings) | +20% FAR. ≤ 30 m² per added car space |
| 55 | Rainwater retention on the plot | +5% FAR per 1 m³ stored per 50 m² of plot, up to +20% |
| 56 | Certified energy-efficient building (TREES or approved body) | Levels 1 to 4: +5, +10, +15, +20% |
| 57 | All bonuses combined | **+20% FAR in total** |

## Building Control law: geometry

### Open space on the plot (MR 55 clause 33)
- Residential and apartment buildings: at least **30%** of the largest floor's area must be open space.
- Commercial and other non-residential buildings: at least 10%. Mixed with residential: 30%.

### Front setback from a public road (MR 55 clause 41)
For buildings over 2 storeys or 8 m:
- Road under 10 m wide: set back at least **6 m from the road centreline**.
- Road 10 to 20 m wide: set back at least **1/10 of the road width** from the road edge.
- Road over 20 m wide: set back at least **2 m** from the road edge.

Smaller buildings on roads under 6 m: 3 m from the centreline.

### Waterways (MR 55 clause 42)
- Canal under 10 m wide: 3 m setback. 10 m or wider: 6 m. Large water bodies (lake, sea): 12 m.

### Height against road width (MR 55 clause 44)
Height at any point must not exceed **2 × the horizontal distance from that point to the far edge of the nearest public road**. Height is measured from road or ground level to the highest point (to the top of the wall for gable or hip roofs).

This is a sloped plane rising from the opposite side of the road. It's the rule that shapes the envelope's street face.

- Clause 45: a plot between two roads of different widths that are at most 60 m apart, where the building's frontage on the wider road is at most 60 m. Use the wider road.
- Clause 46: a corner plot on two roads of different widths. Use the wider road. Length along the narrower road is capped at 60 m.

### Distance from plot boundary (MR 55 clause 50)
Walls with windows, doors, vents or balconies:
- Building up to 9 m tall: at least **2 m** from the boundary.
- Building over 9 m and under 23 m: at least **3 m**.

Blank walls may come closer (minimum 50 cm, or zero with the neighbour's written consent, up to 15 m tall).

### High-rise and extra-large buildings (MR 33, consolidated to MR 69)
- **Scope (clause 1):** high-rise is 23 m or taller, measured from the ground to the roof deck (to the eaves line for gable or hip roofs). Extra-large is 10,000 m² or more of total floor area or on any one floor. Either one triggers the whole regulation.
- **Road access (clause 2):**
  - Up to 30,000 m²: one side of the plot at least **12 m long** must front a public road with a right-of-way of at least **10 m**. That road must keep at least 10 m all the way to another public road of at least 10 m.
  - Over 30,000 m²: the same with **18 m** roads.
  - The frontage strip must be at least 12 m wide all the way to the building and kept clear for fire engines. The Supreme Administrative Court (case 1180/2558) revoked the permits of a hotel and a serviced apartment on Soi Ruam Rudee for failing this and ordered them demolished.
- **Fire lane (clause 3):** a clear 6 m road surface all round the building. It may sit inside a road-side building ban band (such as the 15 m bands below). Where a widening line applies, road width counts from that line.
- **Clause 4, the setback that shapes every tower:** the outermost edge of the building, **above or below ground**, must be at least **6 m from other people's land and from the public road**. Foundations are exempt. So basements must also stay 6 m inside the plot.
- **Clause 5:** FAR ≤ 10. Never binds in ย.10 (plan FAR 8).
- **Clause 6, open space as a share of the plot:** residential at least **30%**. Commercial, public and other non-residential at least **10%**. If any part is residential it's 30%.

### Spacing between buildings on the same plot (MR 55 clause 48, as rewritten by MR 61)
Walls with openings: 4 m (both up to 9 m), 5 m (one up to 9 m, the other 9 to 23 m), 6 m (both 9 to 23 m). Blank walls can come closer (from 2 m). The clause stops at 23 m, so two high-rises on one plot have no MR 55 spacing rule. Each still needs its own 6 m fire lane. In practice they end up at least 6 m apart. The generators use one tower per plot. This only matters as a checklist note.

## Bangkok Building Control Ordinance 2544, chapter 5 (แนวอาคารและระยะต่างๆ)

Bangkok has its own ordinance under Building Control Act s.9 and s.10. Its chapter 5 overlaps MR 55. **Decision: where the two differ, the tool applies the stricter rule** and the checklist names both sources.

- **Clause 49, height vs road:** the same 2× rule as MR 55 clause 44. Exception: within 100 m of a public road at least 80 m wide, with an access of at least 12 m, height is computed from that wide road.
- **Clause 50, road setbacks:** same table as MR 55 clause 41. Exempt: residential buildings of at most 3 storeys, 10 m and 1,000 m².
- **Clause 52(1), open space: residential buildings need at least 30% of the *plot* area** as open space. MR 55 counts 30% of the largest floor, so BMA is usually stricter.
- **Clause 52(6), front open space** for buildings over 2 storeys or 8 m: at least 6 m deep, or 12 m if over 3 storeys. It must run along at least 1/6 of the building perimeter and connect to a 6 m internal road out to a public road.
- **Clause 53:** buildings on a public road skip 52(6) if the road-facing side is more than 1/8 of the building perimeter and sits within 20 m of the road.
- **Clause 54, openings near a private boundary:** at least 2 m (up to 9 m or floor 2), at least 3 m (above 9 m or floor 3 and up). Unlike MR 55 clause 50, this has no 23 m ceiling, so it covers high-rises too.
- **Clause 55, clear space around every building:** at least 1 m (up to 15 m tall), at least 2 m (over 15 m).

### What binds a condo tower in practice
1. **MR 33 clause 4:** every part of the building, basements included, at least 6 m from neighbours and the public road. This beats BMA clauses 54 and 55 (3 m, 2 m). The clause 3 fire lane (6 m surface all round) fits in that same strip.
2. **Front setback:** the larger of the road setback (BMA 50 / MR 55 41) and the 12 m front open space (BMA 52(6)) unless clause 53 applies.
3. **Height plane:** 2× distance to the far edge of the road (BMA 49 / MR 55 44).
4. **Open space:** the largest of MR 33 clause 6 (30% of plot), BMA 52(1) (30% of plot), MR 55 33 (30% of largest floor) and the plan's OSR.

Useful cross-check: the plan's OSR × FAR gives open ground as a share of the plot at full FAR. ย.8 is 5% × 6 = 30%. ย.9 is 4.5% × 7 = 31.5%. ย.10 is 4% × 8 = 32%. พ.5 is 3% × 10 = 30%. The zone tables look calibrated so that full FAR lands at about the same 30% open ground as the building law.

## ย.10 rules by building type

The tool supports five types: condo, apartment for rent, hotel, office and retail. FAR 8 and OSR 4% apply to all five. What changes per type is whether the plan allows it on a given road, how much open space building law wants and how much parking it needs.

### Use limits from the plan (BCP 2556 clause 17)

| Type | Allowed in ย.10? | Condition |
|---|---|---|
| Condo (อาคารชุด) | Yes, any size | None from the plan. Building law still applies |
| Apartment for rent (อาคารอยู่อาศัยรวม) | Yes, any size | Same as condo |
| Hotel | Yes | Over 80 rooms: on a public road of at least 12 m or within 500 m of a station |
| Office | Yes | Over 10,000 m² of operating area: on a public road of at least 12 m or within 500 m of a station |
| Retail (commerce) | Yes | Over 5,000 m² of operating area: 12 m road or within 500 m of a station. Over 10,000 m²: 16 m road or within 500 m of a station |

The office and retail thresholds are on **operating area** (พื้นที่ประกอบการ), not total floor area. The plan's own definition of commerce (พาณิชยกรรม) leaves out hotels and offices, which have their own rows. The tool takes operating area as net floor area without parking, plant and circulation and says so.

**"On a public road of X m" (clause 36, with the 9 Oct 2013 erratum).** The plot needs all of:
- one side at least 12 m long (12 m for the 10 and 12 m tiers, 16 m for the 16 m tier, 30 m for the 30 m tier) on a public road that is its access and has a right-of-way of at least X m;
- that road keeps at least X m all the way along and connects at each end to other public roads: one at least X m, the other at least 8, 8, 12 or 16 m;
- the plot lies within 200, 200, 300 or 500 m of the edge of that road.

Reading of the last condition: it limits how deep from the road the use may sit. No secondary source settled this (DPT webboard and news searches came back empty). The tool measures the plot's furthest point from the frontage road edge and warns when it is past the limit instead of failing the plot.

The tool checks frontage length and depth itself. The onward connections need road widths we don't have. The user confirms them with a checkbox that the checklist cites.

**"Within 500 m of a station" (clause 37)** is measured from the edge of the station platform. We use OSM platform geometry (BTS, MRT, Airport Rail Link) and fall back to the station node with a warning.

**Planned road reserves (clause 45)** are for transport only. Type ก and ข widened roads count as the road boundary when building-control setbacks are measured, so the setback starts from the future road line.

### Open space by type (building law)

| Type | MR 55 clause 33 | BMA 2544 clause 52(1) | Tool applies |
|---|---|---|---|
| Condo, apartment | 30% of the largest floor | 30% of the plot (residential). MR 33 clause 6(1) says the same for high-rise | 30% of plot (the plan's OSR if larger) |
| Hotel | Not used: hotel MR 2566 clause 20 points high-rise and extra-large hotels to MR 33 clause 6(2), the **non-residential 10% of plot**. Clause 18 adds at least 10% of the largest floor (30% if any part is residential) | 10% of plot | 10% of plot and 10% of largest floor (the plan's OSR if larger). Settled, no longer an interpretation |
| Office, retail | 10% of the largest floor | 10% of the plot (non-residential) | The plan's OSR. At FAR 8 that's 4% × 8 = 32% of plot, so it still binds |

In practice the plan's OSR wins for every type at full FAR. The building-law numbers only bind for low-FAR schemes.

### Parking (MR 7 as amended to 2555, and BMA 2544 chapter 9)

Both apply in Bangkok. **Decision: compute both and use the larger.** Every tower we generate is an อาคารขนาดใหญ่ (over 2,000 m², or 15 m and over 1,000 m²), so the large-building floor always applies: **at least 1 space per 120 m² of building area**, or the sum of the per-use rates if that's higher (MR 7 clause 3(1)(ซ), BMA clause 84(16)).

| Type | MR 7 clause 3(1) (Bangkok) | BMA 2544 clause 84 | Tool uses |
|---|---|---|---|
| Condo | 1 per unit, for condos with units of 60 m² or more | 1 per unit, for units of 60 m² or more | max(1 per unit, GFA / 120) |
| Apartment for rent | Not listed separately | Grouped with condos: 1 per unit (units of 60 m² or more) | Same as condo |
| Hotel | 1 per 10 m² of lobby (ห้องโถง) plus 1 per 20 m² of commercial area | 10 spaces for the first 30 rooms, then 1 per 5 rooms up to 100, then 1 per 10 rooms | max(MR 7, BMA, GFA / 120) |
| Office | 1 per 60 m² of office area | 1 per 60 m² | max(area / 60, GFA / 120) |
| Retail (department store) | 1 per 20 m² | 1 per 20 m² | area / 20 |

Fractions round up per use (BMA clause 85). Parking must be on the plot or within 200 m walking distance (MR 7 clause 6, BMA clause 87).

Geometry the tool needs:
- a bay is 2.40 × 5.00 m at 90° (BMA clause 86);
- the aisle is 6 m for 90° parking (BMA clause 88);
- driveways are 6 m two-way or 3.50 m one-way (MR 7 clause 8, BMA clause 88);
- a car park with 15 or more spaces must open onto a public road of at least 6 m (BMA clause 90), and the driveway centreline must be at least 20 m from a junction (BMA clause 89).

For the area estimate we use about 30 m² per space including aisles and ramps, a standard planning figure, not a legal one.

Assumptions to keep visible:
- MR 7 clause 3(1) covers the old Bangkok municipality (Revolutionary Council announcement 25, 1971). We assume Watthana and Khlong Toei fall inside it. The BMA ordinance covers all of Bangkok anyway and gives the same office, retail and condo rates, so the answer barely changes.
- Whether parking floors count toward the 120 m² large-building rate isn't stated. We compute it on GFA without parking, which is the less circular reading.
- FAR counts every floor including above-ground parking (BCP clause 4 and clause 54 imply this). Basement parking is the usual way Bangkok towers keep FAR for sellable space, so the designs put parking below ground first.

## Site-specific overlays

Bangkok ordinances under Building Control Act s.9 (and ministry regulations under s.8) add bans on top of the plan. We went through the Bangkok Metropolitan Council ordinance list and the ASA index, read each candidate in the Gazette, then tested its geometry against the 13 ย.10 polygons (Overture roads and water, 2026-10-21.0). Area numbers are the order of features in `bkk-zoning-2556.geojson`.

| Overlay | What it bans | Touches ย.10? |
|---|---|---|
| Victory Monument, BMA 2522 | Height over 16 m within 200 m of the monument centre, over 24 m from 200 to 300 m | **Yes.** Area 9 (5.1 ha) is 2.65 ha inside 200 m and 4.53 ha inside 300 m. Area 8 (Phaya Thai, 152 ha) has 0.49 ha inside 200 m and 2.64 ha inside 300 m |
| Victory Monument, MR 2563 (s.8) | Within 300 m: cream walls, dark grey roofs, no reflective cladding | **Yes**, same parts of areas 8 and 9. A material rule, shown as a note |
| Narathiwat Ratchanakharin, BMA 2540 | Within 15 m of the road boundary, both sides, from Surawong to the river: no shophouses, commercial buildings, hotels, malls, warehouses or factories; nothing over 12 m tall or over 1,000 m²; nothing closer than 1 m to the boundary or 2 m to another building | **Yes.** About 720 m of area 6 (Sathorn side, lat 13.704 to 13.707) sits on the road. Area 1 is 172 m away, outside the band |
| North-south road, Sathorn Tai to Rama 3, BMA 2540 | Within 15 m of the road boundary, both sides: the same banned types; nothing over 15 m or over 2,000 m² | **Likely yes.** The ordinance doesn't name the road. Its subdistricts (Yan Nawa, Thung Wat Don, Bang Khlo) and end points match Charoen Rat Road, which runs along area 6. Confidence medium: shown as "probable" |
| Ratchadaphisek, Khlong Toei, BMA 2530 (Sunthornkosa junction to Sukhumvit) | 15 m band: banned types plus large buildings | No. Area 3 is 171 m from the road |
| Ratchadaphisek and Rama 3, BMA 2545 | 15 m band: banned types; over 15 m; over 2,000 m² | No. Nearest ย.10 area is more than 300 m away |
| Ekkamai to Ram Inthra expressway parallel road, BMA 2540 | 15 m band: banned types; over 15 m; over 2,000 m² | No. The parallel road (Pradit Manutham) ends more than 300 m from area 10 |
| Chao Phraya banks, BMA 2542 | 0 to 3 m: no buildings. 3 to 15 m: up to 8 m. 15 to 45 m: up to 16 m | No. Areas 5 and 6 are 270 m and 169 m from the river |
| Dusit, BMA 2526 amended 2535 | Height caps of 12 and 20 m west of Rama 6 Rd | No. Area 8 is 800 m east of Rama 6 Rd |
| Benjakitti, BMA 2547 amended 2557 | After 2557 only the park itself is left | No |
| Parliament (Kiak Kai), MR 2560 | Height caps near the river in Dusit and Bang Sue | No |
| Retail and wholesale, BMA 2548 | See below | **Yes, all of ย.10** |

How the tool uses them: each overlay is a polygon in the site data. A plot that overlaps one gets the overlay's rule added to the envelope plus a checklist row citing the ordinance. For a road band that rule is a 15 m strip from the road boundary that the tower must stay out of (only small low buildings are allowed there). For Victory Monument it is a height cap. MR 33 clause 3 lets the fire lane run inside these strips.

Confidence: high for the overlays we read and mapped. Medium that the list is complete: we went through the s.9 ordinance titles on the council list and the ASA index. Ministry s.8 regulations are only searchable by keyword.

### Retail and wholesale ordinance (BMA 2548)

ข้อบัญญัติกรุงเทพมหานคร เรื่อง กำหนดบริเวณห้ามก่อสร้าง ดัดแปลง หรือเปลี่ยนการใช้อาคารบางชนิดหรือบางประเภท ในพื้นที่บางส่วนในท้องที่กรุงเทพมหานคร พ.ศ. 2548 (Gazette เล่ม 122 ตอนพิเศษ 36 ง, 30 Apr 2005).

- It covers **"retail and wholesale buildings"**: stores of 300 m² or more selling many kinds of everyday goods (supermarkets, hypermarkets, big-box stores). A mall of specialty shops or an office podium with cafés isn't this type.
- All ย.10 areas fall in its **zone 3** (inner and middle Bangkok). A 2025 REIT valuation still cites zone 3 in force.
- In zone 3 such a store is allowed only at **300 to 1,000 m²** and only with: a road of at least 30 m; 200 m from a junction; a 50 m front setback; 6 m to the sides and back; 30% of the plot open with half of it planted; 500 m from temples, schools and hospitals; and an EIA or traffic plan. Over 1,000 m² is banned.
- Tool: the retail type gets a "sells everyday goods (supermarket type)" toggle. When on, the checklist applies these rules. When off, a note explains why they don't apply.

## Zone choice

**ย.10 (brown, high-density residential): FAR 8, OSR 4%, half the open space planted.** Demo centred on the largest ย.10 area, Sukhumvit between Asok and Thong Lo (2.85 km², centroid 13.7363, 100.5724).

Why:
- The plan's purpose for ย.10 (clause 17) is inner-city housing next to the CBD and transit. Condos are the intended use, and the plan puts no size cap on them, so the envelope is shaped by FAR, OSR and building law. That's the interesting part to show.
- The sois vary from under 6 m to over 20 m. That flips the road setback, the 2× height plane and the MR 33 access test (10 m road for high-rises, 18 m above 30,000 m²). Plots one soi apart give very different answers.
- It's on BTS stations, so the 500 m rules matter for the other building types (hotels over 80 rooms, offices over 10,000 m², retail over 5,000 m²).

All 13 ย.10 areas use the same rules, so the tool works anywhere in ย.10. A plot drawn outside ย.10 gets flagged.

## Site data

| Layer | Source | Quality | Decision |
|---|---|---|---|
| Zone polygons | BMA City Planning ArcGIS service `3d-cpd.bangkok.go.th/ArcGIS/rest/services/DOL/LupDolWms/MapServer`, layer 1 "ผังเมืองรวม 2556" (EPSG:32647). The server resets connections from our network; we used an extract (498 zones) from the public repo Kanesuan/KNS.MAP | Polygon count per zone matches the sub-area count in BCP clause 7 exactly for all 25 zone types (e.g. ย.10 = 13, ย.9 = 30, พ.3 = 43). The extract script (KNS.MAP `scripts/ingest/arcgis-legacy.mjs`) pulled it from the BMA service on GitHub Actions on 2026-10-10 with `maxAllowableOffset` 0.00002° and 6 decimals: **boundaries are generalised by at most about 2 m**, otherwise official | Use it for zone lookup and display. Plots within 5 m of a zone edge get a "check the official map" warning. Our own fetch (`scripts/data/fetch_bma_zoning.py`, workflow `fetch-bma-zoning.yml`) was refused on 2026-12-04 from GitHub runners over both http and https, so the server now blocks those too or is down |
| Planned road reserves | Same BMA service, layer 0. 136 planned roads with right-of-way 12 to 60 m | Official | Show them. A plot crossed by a planned road reserve gets a warning (that land is reserved for widening) |
| Surrounding buildings | Overture Maps 2026-10-21.0, buildings theme. Around Phrom Phong (1 km²): 3,698 buildings, 57% OSM, 36% Google Open Buildings, 7% Microsoft | **Only 4.5% of buildings (19% of footprint area) carry height or floors.** The tagged ones include the big towers (up to 222 m / 52 floors) | See "Building heights" below |
| Roads | Overture transportation segments (from OSM) | **0 of 743 segments have a width.** Classes are good (primary, tertiary, residential, service) | Right-of-way width of the frontage road is a **user input**, pre-filled from the road class and the BMA planned width where one exists. The rules depend on it too much to guess silently |
| Transit stations | OSM via Overpass (`railway=station`). 40 stations in the Sukhumvit box | Good. Overture "places" were unusable: duplicates, wrong positions, Asok and Phrom Phong missing | Count BTS, MRT and Airport Rail Link. Exclude SRT diesel stations (Khlong Tan, Mae Nam, Chitlada) and the "MRTA" office node. The plan measures 500 m from the platform edge (clause 37), so we use OSM platforms and fall back to the station node with a warning |

Data copies are in `research/data/`. Licences: OSM-derived data is ODbL (attribution "© OpenStreetMap contributors"). Overture is ODbL or CDLA depending on source. The BMA plan map is a legal instrument; no licence is stated.

### Building heights

Sources checked for the Phrom Phong box (about 1 km²):

| Source | Result |
|---|---|
| OpenStreetMap (via Overture 2026-10-21.0) | 165 of 3,698 buildings have height or floors. Includes most big towers: 62 of 153 footprints over 1,000 m² |
| Google / Microsoft ML footprints (via Overture) | Footprints only, no heights here |
| **GlobalBuildingAtlas LoD1** (TUM 2025), Parquet on Source Cooperative (`s3://us-west-2.opendata.source.coop/tge-labs/globalbuildingatlas-lod1/e100_n15_e105_n10.parquet`) | **Height for all 3,054 buildings.** Against 163 OSM-recorded heights: under 23 m it reads +12.7 m high; 23 to 60 m it's close (+1.6 m); over 60 m it reads **37 m low** (222 m tower shows as 106 m). Satellite heights saturate on towers |
| Wikidata (CC0) | Only 11 buildings with height or floors in all of central Bangkok. Too sparse |
| BMA 3D city model | Not published as open data. The BMA servers also block us |
| 3D-GloBFP (Zenodo, Asia volume) | Same family of satellite estimates as GBA. Not tested; expect the same tower problem |
| **Google Open Buildings 2.5D Temporal** (2023 layer), public GCS bucket `open-buildings-temporal-data`, no account needed. Tile `v1/geotiffs/30e2c_2023_06_30/tile_wHHmRWWfT5c.tif` (1.8 GB COG, range reads work). Bands: fractional count, height, presence | Raster, not per building: we take the 90th-percentile height inside each footprint. Against OSM: under 23 m +10.0 m; 23 to 60 m +8.7 m; over 60 m **15.5 m low**. **Caps at about 99 m** (max in the whole window), so every supertall reads 90 to 98 m. Better than GBA on towers, similar on low-rise. Licence CC BY 4.0 or ODbL: commercial use OK |
| Google Photorealistic 3D Tiles | Visual only. Billed per tile request: 1,000 free a month, then $6 per 1,000 (official SKU page). A single site view loads hundreds of tiles. Thailand's row in the coverage table doesn't clearly list 3D. Policy forbids extracting heights or geometry from it |

**Decision: blend, in this order.**
1. OSM recorded height (or floors × 3.2 m): most towers, the most accurate source.
2. Google Open Buildings 2.5D: 90th percentile in the footprint, for everything else. Better on towers than GBA and a commercial-friendly licence.
3. GlobalBuildingAtlas: only where the Google raster has no building pixels.

**Built for all 13 ย.10 areas plus 300 m of context** (`scripts/data/build_buildings.py` -> `research/data/buildings-y10.geojson`, 48,035 buildings, 2026-12-04):

| Height source | Buildings |
|---|---|
| OSM height | 277 |
| OSM floors × 3.2 m | 3,275 |
| Google 2.5D | 38,056 |
| GlobalBuildingAtlas | 4,454 |
| Default 6 m (no data, mostly sheds and footprints cut by a raster tile edge) | 1,973 |

297 buildings of 60 m or more have an OSM height. Another 285 read 60 m or more from Google with no OSM value; those are likely capped near 99 m and may be taller.

Each building keeps its source so the UI can show it. Known gaps: towers taller than about 100 m with no OSM height still read short (capped by Google). Low-rise reads about 10 m high in both satellite sources. A per-band correction fitted on the OSM pairs could fix that bias.

## Open gaps

1. **BMA 2544 amendments.** We read the 2544 base text. Later amendments to chapter 5, if any, aren't checked. BMA 2566 only repealed old outer-district ordinances and doesn't touch it.
2. **Clause 36 "within X m of the road edge".** Read as a depth limit and warned on, not failed (see above).
3. **The unnamed north-south road.** Matched to Charoen Rat Road from its subdistricts and end points. The Gazette map page wasn't in the copy we read.
4. **MR 7 Bangkok area.** We assume the ย.10 areas sit inside the 1971 municipality. BMA rates match for most types anyway.
5. **Zone edges.** The polygons are generalised by up to about 2 m. Plots within 5 m of an edge get a warning.
