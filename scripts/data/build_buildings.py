"""Context buildings with blended heights for every ย.10 area.
Order: OSM height -> Google 2.5D (p90 in footprint) -> GlobalBuildingAtlas -> default.
Usage: python build_buildings.py <zoning.geojson> <out.geojson>"""
import json
import sys

import duckdb
import numpy as np
import rasterio
from rasterio.features import rasterize
from rasterio.warp import transform_geom
from rasterio.windows import Window, from_bounds
from shapely.geometry import mapping, shape
from shapely.ops import transform as shp_transform, unary_union

ZONE = "ย.10"
CONTEXT_BUFFER_M = 300
FLOOR_HEIGHT_M = 3.2
DEFAULT_HEIGHT_M = 6.0
MIN_GOOGLE_PIXELS = 8
BLOCK_M = 1000
UTM = "EPSG:32647"
OVERTURE_RELEASE = "2026-10-21.0"
OVERTURE = f"s3://overturemaps-us-west-2/release/{OVERTURE_RELEASE}/theme=buildings/type=building/*"
GBA = "s3://us-west-2.opendata.source.coop/tge-labs/globalbuildingatlas-lod1/e100_n15_e105_n10.parquet"
GOOGLE_BASE = "https://storage.googleapis.com/open-buildings-temporal-data/v1/geotiffs/3"
GOOGLE_TILES = [
    "0e2c_2023_06_30/tile_wHHmRWWfT5c.tif",
    "0e2c_2023_06_30/tile_2PjBfguk1SU.tif",
    "0e2c_2023_06_30/tile_e8vOJWI2QUE.tif",
    "0e2c_2023_06_30/tile_TUbAVMbK-oo.tif",
    "11d4_2023_06_30/tile_DCVo88P8a5Q.tif",
    "11d4_2023_06_30/tile_d2Y2VE1ssR4.tif",
]


def to_utm(geom):
    return shape(transform_geom("EPSG:4326", UTM, mapping(geom)))


def to_wgs(geom):
    return shape(transform_geom(UTM, "EPSG:4326", mapping(geom)))


def context_areas(zoning_path):
    zones = [shape(f["geometry"]) for f in json.load(open(zoning_path))["features"]
             if f["properties"]["zone"] == ZONE]
    return [to_wgs(to_utm(z).buffer(CONTEXT_BUFFER_M)) for z in zones]


def query_vectors(area_wkt, bounds):
    xmin, ymin, xmax, ymax = bounds
    con = duckdb.connect()
    con.execute("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial;"
                "SET s3_region='us-west-2'; SET geometry_always_xy = true;")
    bbox_filter = f"bbox.xmin < {xmax} AND bbox.xmax > {xmin} AND bbox.ymin < {ymax} AND bbox.ymax > {ymin}"
    con.execute(f"""CREATE TABLE o AS SELECT id, height, num_floors, sources[1].dataset AS dataset, geometry
        FROM read_parquet('{OVERTURE}', hive_partitioning=1)
        WHERE {bbox_filter} AND ST_Intersects(geometry, ST_GeomFromText('{area_wkt}'))""")
    con.execute(f"""CREATE TABLE g AS SELECT height AS gba_h, geometry
        FROM read_parquet('{GBA}') WHERE {bbox_filter}""")
    # GBA height goes to the Overture footprint it overlaps most, if over half
    rows = con.execute("""
        WITH m AS (
          SELECT o.id, g.gba_h, ST_Area(ST_Intersection(o.geometry, g.geometry)) / ST_Area(o.geometry) AS overlap
          FROM o JOIN g ON ST_Intersects(o.geometry, g.geometry)
          QUALIFY row_number() OVER (PARTITION BY o.id ORDER BY overlap DESC) = 1)
        SELECT o.id, o.height, o.num_floors, o.dataset, ST_AsGeoJSON(o.geometry),
               CASE WHEN m.overlap > 0.5 THEN m.gba_h END
        FROM o LEFT JOIN m USING (id)""").fetchall()
    return [dict(id=r[0], osm_h=r[1], floors=r[2], dataset=r[3], geom=shape(json.loads(r[4])), gba_h=r[5])
            for r in rows]


def block_heights(src, members):
    union_bounds = unary_union([g for _, g in members]).bounds
    win = from_bounds(*union_bounds, src.transform).round_offsets().round_lengths()
    win = win.intersection(Window(0, 0, src.width, src.height))
    height = src.read(2, window=win)
    presence = src.read(3, window=win)
    labels = rasterize(((g, i + 1) for i, g in members), out_shape=height.shape,
                       transform=src.window_transform(win), fill=0, dtype="int32")
    mask = (labels > 0) & (presence > 0.5)
    order = np.argsort(labels[mask], kind="stable")
    lab, vals = labels[mask][order], height[mask][order]
    starts = np.flatnonzero(np.r_[True, lab[1:] != lab[:-1]]) if lab.size else np.array([], int)
    out = {}
    for s, e in zip(starts, np.r_[starts[1:], lab.size]):
        if e - s >= MIN_GOOGLE_PIXELS:
            out[int(lab[s]) - 1] = float(np.percentile(vals[s:e], 90))
    return out


def google_heights(buildings):
    """Return {building index: p90 height} from the Google 2.5D tiles."""
    result = {}
    utm_geoms = [to_utm(b["geom"]) for b in buildings]
    for tile in GOOGLE_TILES:
        with rasterio.open("/vsicurl/" + GOOGLE_BASE + tile) as src:
            tb = src.bounds
            todo = [i for i, g in enumerate(utm_geoms) if i not in result
                    and g.bounds[0] >= tb.left and g.bounds[2] <= tb.right
                    and g.bounds[1] >= tb.bottom and g.bounds[3] <= tb.top]
            if not todo:
                continue
            blocks = {}
            for i in todo:
                c = utm_geoms[i].centroid
                blocks.setdefault((int(c.x // BLOCK_M), int(c.y // BLOCK_M)), []).append(i)
            for members in blocks.values():
                result.update(block_heights(src, [(i, utm_geoms[i]) for i in members]))
            print(f"{tile}: {len(todo)} footprints in {len(blocks)} blocks", file=sys.stderr)
    return result


def blend(b, google_h):
    if b["osm_h"]:
        return b["osm_h"], "osm_height"
    if b["floors"]:
        return b["floors"] * FLOOR_HEIGHT_M, "osm_floors"
    if google_h is not None:
        return google_h, "google_2_5d"
    if b["gba_h"]:
        return b["gba_h"], "gba"
    return DEFAULT_HEIGHT_M, "default"


def main(zoning_path, out_path):
    area = unary_union(context_areas(zoning_path))
    buildings = query_vectors(area.wkt, area.bounds)
    print(f"{len(buildings)} buildings", file=sys.stderr)
    google = google_heights(buildings)
    features, counts = [], {}
    for i, b in enumerate(buildings):
        h, source = blend(b, google.get(i))
        counts[source] = counts.get(source, 0) + 1
        features.append({"type": "Feature", "geometry": mapping(b["geom"]), "properties": {
            "id": b["id"], "height_m": round(h, 1), "height_source": source, "footprint_source": b["dataset"],
            "osm_h": b["osm_h"], "osm_floors": b["floors"],
            "google_h": None if google.get(i) is None else round(google[i], 1),
            "gba_h": None if b["gba_h"] is None else round(b["gba_h"], 1)}})
    json.dump({"type": "FeatureCollection", "features": features}, open(out_path, "w"))
    print(json.dumps(counts), file=sys.stderr)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
