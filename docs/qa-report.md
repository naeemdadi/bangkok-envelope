# QA report: live site test, 2026-12-05

Tested on http://localhost:5173 (dev build) in Chrome at 1470 × 713. Every finding below comes from using the site, either by clicking or by loading plots through the shared-link URL. A few root causes were confirmed by calling the app's own modules in the page console.

## Requirements check

| Brief requirement | Status | Notes |
|---|---|---|
| Input: plot drawn on a map | Met | Click to draw, drag corners, add points from midpoints. |
| Input: location or zone | Met | 13 ย.10 areas; out-of-zone plots are rejected. |
| Input: road it faces | Met | Auto-matched from OSM, editable width and confirmations. |
| Input: building type | Met | Condo, apartment, hotel, office, retail (+ everyday-goods toggle). |
| Output: rules that apply (FAR, open space, setbacks, height) | Partly | FAR, open space, height plane, use limit, station and overlays are listed. **Setbacks are not in the rules summary.** They only show up per design in the checklist. |
| Output: the space the building may fill | Met | 3D envelope, high-rise and low-rise volumes, sloped by the height plane. |
| Output: at least two designs that fit, each with a pass/fail checklist | **Not met on common plots** | On any plot whose only road is under 10 m (most sois), A and B fail MR 33 road access. Only C fits. |
| Any plot shape | Mostly | L, triangle, pentagon and 24-gon all work. Duplicate corner crashes the app. Self-crossing plot is accepted as 0 m². |
| Accurate: follows outline, each rule visibly changes it, floor areas add up | Partly | Envelope follows the outline. Floor areas add up in the engine (checked). The UI shows no breakdown. With no legend a viewer can't tell which rule shaped what. |
| Real site in 3D | Met | Real buildings and roads; buildings on the plot are hidden. |
| Live: plot, road, type update with no reload | Met | Edits, edge toggles and type switches update in about 50 to 150 ms. |
| Finished: smooth, client-ready | Partly | Several rough edges below (number inputs, off-screen plots, crash). |

## Findings, most severe first

### High

1. **App crashes to a blank page when two corners coincide.** A zero-length edge produces a NaN normal and polyclip throws "degenerate segment". There is no error boundary. The whole page goes white. Reachable by dragging one corner onto another or from a shared link.
2. **Only one design fits on plots facing a narrow soi.** With an 8 m road, A (podium + slab) and B (point tower) both fail "High-rise road access" (MR 33 needs 10 m). The brief asks for at least two designs that fit. This hits the most common Bangkok plot type.
3. **Number fields can't be typed into normally.** Each keystroke is validated against min and max. Invalid values are dropped. Select-all then typing "120" in unit size gives **452**. Select-all then Backspace snaps back to the old value. This affects unit size, net-to-gross, lobby share and every road width.
4. **The map doesn't go to the plot.** Opening a shared link flies to the area centre, not the plot. The Sukhumvit test plot was off-screen and I had to find it by hand. Switching area while a plot exists does the same. The results panel keeps showing the old plot.
5. **Setbacks are missing from the rules summary** and there is **no map legend**. The brief names setbacks explicitly. The blue (high-rise) and green (low-rise) volumes are unexplained. Frontage edges use the same blue as Terra Draw's selection outline. You can't tell the road edges apart.

### Medium

6. **Self-crossing (bow-tie) plot** is accepted as 0 m². The envelope is still drawn as two triangles while every design says "no buildable area". It should be rejected with a clear message.
7. **Zone check is inconsistent.** A 60 × 60 m plot half in ย.10 and half in พ.5 is rejected as "in พ.5". A 64 ha plot that runs across Sukhumvit and other zones is accepted as ย.10 with no warning. Plots crossing a public road aren't flagged either.
8. **Design C reports "no buildable area" on large or deep plots** where plenty of low-rise area exists (30 × 302 m plot, 64 ha plot).
9. **Design C turns into a one-storey slab on big plots.** On a 16,061 m² plot it gives 1 floor, 4.5 m, 9,520 m². That's legal. It isn't a credible concept.
10. **Design B can be absurdly slender.** On the 30 × 302 m plot it's a 430 m, 143-floor tower on an 18 m wide plate.
11. **Everyday-goods retail.** Design A is a 1-storey, 4.5 m box but still fails "High-rise road access". The MR 33 flag isn't cleared when the result is low-rise. A and B come out identical. The rules row says "Up to 299 m² floor area" while the cards show 629 m² floor area (parking counted). That reads as a contradiction.
12. **Road frontage is over-detected.** OSM "service" ways (often private driveways) are ticked as public frontage. A 24-sided plot got 20 frontage edges, each with its own width box to confirm.
13. **Narrowing a road can grow the design.** Changing Sukhumvit from 30 m to 8 m raised A from 23,151 to 23,906 m² and from 52.5 to 67.5 m. Height control switched to the wider Soi 31 (a valid corner rule). It also shows A wasn't using the capacity the 30 m road gave. A client will read this as a bug.
14. **Redraw deletes the current plot straight away.** Pressing Escape mid-draw then leaves nothing and there's no undo. There's also no visual cue that you're in drawing mode.

### Low

15. **Shared-link values aren't range-checked.** `d=-5,9` loads unit size −5 m² and net-to-gross 9, which gives "Units 0". `a=999` shows "Area 1" in the dropdown while the map uses another area.
16. **Overlays row lists both Victory rings** ("Height cap 16 m · Height cap 24 m") instead of the binding one.
17. **Design names don't change when height is capped.** At Victory Monument, A ("Podium + slab") and B ("Point tower") are both 4-storey blocks under the 16 m cap.
18. **"Rules and sources" link returns 404.** The repo is private. This is fixed once the repo goes public.
19. **Narathiwat road band never applies.** In our data ย.10 only touches Narathiwat at a corner. No ย.10 plot can front it. Worth confirming that's real and not a zone-data gap.
20. **Performance.** First load downloads about 7 MB (2.8 MB roads, 1.9 MB buildings, 2 MB JS). Normal plots take 50 to 85 ms per change. A 64 ha plot takes about 800 ms per change (330 ms designs, 455 ms for a 511k-triangle envelope mesh). The mesh is also rebuilt on every view toggle.
21. **The edge list still shows for plots outside the zone.**

## What works well

- Drawing, corner dragging and midpoint insertion update rules, envelope, designs and checklist live.
- Road matching on real roads: Sukhumvit (primary, 30 m), Soi 31 (12 m), Phahonyothin (30 m).
- Use limits: the hotel 80-room cap is lifted by the station (≤ 500 m) and by the BCP 36 road tier once confirmed. The office cap shows 13,333 m² when no station is nearby.
- Victory Monument 16 m cap binds every design (13.5 m).
- Floor areas reconcile in the engine: GFA = above-ground floors + basements. Open space = plot − coverage. All masses sit inside the plot.
- Tiny (64 m²) and out-of-zone plots get clear messages.
- Shared links restore type, view, plot and edge settings.

## Not tested

- Narrow-screen layout: the browser window couldn't be resized from the test harness.
- Real frame rate while orbiting: requestAnimationFrame doesn't tick during automated drags.
- Production build (`pnpm preview`): everything here ran on the dev server.

## Fix status (same day)

Fixed and re-checked in the browser: 1 to 12, 14 to 17 and 21. Notes on the rest:

- **4.** Shared links and seeded plots now fit the map to the plot. Switching area clears the plot.
- **9 and 10.** Design C now prefers 3 or more floors. Towers are capped at 10 times their shorter side.
- **11.** MR 33 is now judged by the result (23 m or 10,000 m²). The use limit row says parking isn't counted.
- **13.** Kept. Narrowing one road can move height control to a wider corner road, which the rules allow.
- **18.** Fixed once the repo is public.
- **19.** Kept as an observation about the zone data.
- **20.** The envelope mesh now scales with plot size: 38k triangles in 28 ms on the 64 ha plot, down from 511k in 455 ms. First-load size is unchanged.
- Everyday-goods retail still gives three near-identical designs, because the 299 m² cap leaves no room to vary them.
