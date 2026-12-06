# Bangkok plot envelope

Draw a plot in Bangkok's ย.10 zone and see what you can build on it. The tool works out the rules that apply, the 3D space a building may fill and three concept designs, each with a pass/fail checklist tied to the clause behind it.

**Live:** https://bangkok-envelope-875.netlify.app

Scope is one zone done properly: ย.10 (high-density residential, Bangkok Comprehensive Plan 2556), all 13 of its areas. Plots outside ย.10 are rejected with the zone they fall in. No numbers are guessed for other zones.

## What it does

1. **Pick an area and draw the plot.** Click the corners on the map, then click the first corner to close it. Corners stay draggable and you can add points from edge midpoints. Any shape works.
2. **Roads are matched for you.** Each plot edge is checked against OSM roads and BMA planned roads. Road edges are ticked with an estimated right-of-way width that you can correct and confirm.
3. **Pick a building type.** Condo, apartment for rent, hotel, office or retail, with the programme numbers that matter for each (unit or key size, net-to-gross, lobby share).
4. **Read the results.**
   - The rules for this plot: FAR, open space, setbacks, height plane, use limits, nearest station and overlays.
   - The envelope in 3D: a high-rise volume (6 m from every edge, under the road height plane) and a low-rise volume under 23 m.
   - Three designs that fit. Each card shows floor area, height, units and parking, plus the rule that stopped it growing. Each has a checklist with the clause for every line.

Everything recomputes in the browser as you drag a corner, change a road width or switch type. The URL holds the full state, so a link reproduces the exact plot and settings.

## How it works

- **Rules** come from the plan, the Building Control Act ministerial regulations (MR 7, 33, 55) and Bangkok ordinances. The research, sources and judgement calls are in [research/bangkok-rules.md](research/bangkok-rules.md). How each rule becomes geometry is in [docs/spec.md](docs/spec.md).
- **Geometry** runs in metres in a local frame centred on the plot. The envelope is the plot minus edge setbacks, with a height limit at every point from the road height plane and any overlay cap.
- **Designs** are found by searching rectangles inside the envelope and sizing them floor by floor against height, FAR, open space, parking, use limits and the MR 33 high-rise rules. When no road is wide enough for a high-rise, A and B switch to low-rise schemes.
- **The map** is MapLibre with an OpenFreeMap basemap. Surrounding buildings are extruded to their real heights. The envelope is a three.js layer and the designs are extruded floor by floor.

```
src/
  rules/      constants, programme maths and types
  envelope/   setbacks, buildable footprint, height plane
  designs/    design generators and the checklist
  geo/        polygon clipping, local frame, rectangle search
  data/       loading site data and analysing a drawn plot
  map/        MapLibre view, envelope layer, colours
  ui/         input and results panels
  constants/  all user-facing copy
```

## Site data

Static files in `public/data/`, built by the Python scripts in `scripts/data/`.

| Layer | Source |
|---|---|
| Zones and planned roads | BMA Comprehensive Plan 2556 map service (zones via a public extract, boundaries generalised by up to about 2 m) |
| Roads | Overture Maps transportation (from OSM) |
| Rail stations and platforms | OpenStreetMap via Overpass |
| Building heights | OSM height or floors first, then Google Open Buildings 2.5D, then GlobalBuildingAtlas |

Hover any building on the map to see its height and where it came from. Known gaps are listed at the end of [research/bangkok-rules.md](research/bangkok-rules.md).

Licences: OSM-derived data © OpenStreetMap contributors (ODbL). Google Open Buildings 2.5D is CC BY 4.0. Basemap © OpenMapTiles, served by OpenFreeMap.

## Run it locally

Needs Node 24 and pnpm.

```sh
pnpm install
pnpm dev          # http://localhost:5173
```

## Checks

```sh
pnpm lint         # oxlint
pnpm test         # vitest: geometry, envelope and design rules
pnpm e2e          # Playwright: draw a plot, confirm a road, switch type
pnpm build        # type-check and production build into dist/
```

The end-to-end test stubs the basemap so it runs offline.

## Rebuilding the data

The scripts need Python with `duckdb`, `rasterio`, `shapely` and `numpy`. Raw downloads go to `research/data/` (ignored by git).

```sh
python scripts/data/build_buildings.py research/data/bkk-zoning-2556.geojson research/data/buildings-y10.geojson
python scripts/data/build_site_data.py research/data public/data
```

`build_site_data.py` expects `bkk-zoning-2556.geojson` and `bkk-planned-roads-2556.geojson` in `research/data/`. `fetch_bma_zoning.py` pulls them from the BMA map service, but that server refused our connections on 2026-12-04. The zones came from a public extract instead (details in the research notes).

## Deploy

`netlify.toml` builds with `pnpm build` and publishes `dist/`. It's a static site with no backend.
