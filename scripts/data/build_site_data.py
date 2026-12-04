"""Static site data for the app: zones, planned roads, roads, transit platforms, overlays
and per-area context buildings for every ย.10 area. Rules behind the overlays are in
research/bangkok-rules.md. Usage: python build_site_data.py <research/data dir> <out dir>"""
import json
import os
import sys
import time
import urllib.parse
import urllib.request

import duckdb
from rasterio.warp import transform_geom
from shapely.geometry import Point, mapping, shape
from shapely.ops import unary_union
from shapely.validation import make_valid

ZONE = "ย.10"
CONTEXT_M = 300
STATION_SEARCH_M = 800
CORRIDOR_M = 40
UTM = "EPSG:32647"
OVERTURE = "s3://overturemaps-us-west-2/release/2026-10-21.0/theme=transportation/type=segment/*"
OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
USER_AGENT = "bkk-envelope-data/0.1"
DROP_ROAD_CLASSES = {"footway", "steps", "path", "cycleway", "bridleway", "sidewalk", "crosswalk"}
MASS_TRANSIT_NETWORKS = {"BTS", "ARL", "MRT"}
PLATFORM_MATCH_M = 300
VICTORY_MONUMENT = (100.53834, 13.76493)
HEIGHT_SOURCE_CODES = {"osm_height": "o", "osm_floors": "f", "google_2_5d": "g", "gba": "a", "default": "d"}

ROAD_BANDS = [
    {"id": "narathiwat-2540", "road": "ถนนนราธิวาสราชนครินทร์", "band_m": 15, "max_height_m": 12,
     "max_floor_area_m2": 1000, "ordinance": "BMA ordinance 2540, Narathiwat Ratchanakharin Rd (Surawong to the river)",
     "confidence": "confirmed"},
    {"id": "north-south-2540", "road": "ถนนเจริญราษฎร์", "band_m": 15, "max_height_m": 15,
     "max_floor_area_m2": 2000, "ordinance": "BMA ordinance 2540, north-south road from Sathorn Tai to Rama 3",
     "confidence": "probable"},
]
HEIGHT_RINGS = [
    {"id": "victory-200", "radius_m": 200, "inner_m": 0, "max_height_m": 16},
    {"id": "victory-300", "radius_m": 300, "inner_m": 200, "max_height_m": 24},
]


def to_utm(geom):
    return shape(transform_geom("EPSG:4326", UTM, mapping(geom)))


def to_wgs(geom):
    return shape(transform_geom(UTM, "EPSG:4326", mapping(geom)))


def round_coords(obj, digits=6):
    if isinstance(obj, float):
        return round(obj, digits)
    if isinstance(obj, (list, tuple)):
        return [round_coords(v, digits) for v in obj]
    if isinstance(obj, dict):
        return {k: round_coords(v, digits) for k, v in obj.items()}
    return obj


def feature(geom, props):
    return {"type": "Feature", "geometry": round_coords(mapping(geom)), "properties": props}


def write(path, features):
    with open(path, "w") as f:
        json.dump({"type": "FeatureCollection", "features": features}, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{os.path.basename(path)}: {len(features)} features, {os.path.getsize(path) // 1024} KB", file=sys.stderr)


def overpass(query):
    body = urllib.parse.urlencode({"data": query}).encode()
    for attempt in range(8):
        url = OVERPASS[attempt % len(OVERPASS)]
        try:
            req = urllib.request.Request(url, data=body, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=180) as resp:
                return json.load(resp)
        except Exception as exc:
            wait = 10 * 2 ** min(attempt, 4)
            print(f"overpass attempt {attempt + 1} ({url}) failed: {exc}; waiting {wait}s", file=sys.stderr)
            time.sleep(wait)
    raise RuntimeError("Overpass unavailable")


def build_zones(zoning, areas_utm, context_utm):
    clip = context_utm.buffer(200)
    features = []
    for i, z in enumerate(areas_utm):
        features.append(feature(to_wgs(z), {"zone": ZONE, "area": i}))
    for f in zoning["features"]:
        if f["properties"]["zone"] == ZONE:
            continue
        g = make_valid(to_utm(shape(f["geometry"])))
        if g.intersects(context_utm):
            clipped = g.intersection(clip)
            features.append(feature(to_wgs(clipped), {"zone": f["properties"]["zone"]}))
    return features


def build_planned_roads(planned, context_utm):
    return [feature(shape(f["geometry"]), f["properties"]) for f in planned["features"]
            if to_utm(shape(f["geometry"])).intersects(context_utm)]


def query_roads(bounds):
    xmin, ymin, xmax, ymax = bounds
    con = duckdb.connect()
    con.execute("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial; SET s3_region='us-west-2';")
    return con.execute(f"""SELECT id, class, names.primary, ST_AsGeoJSON(geometry) FROM read_parquet('{OVERTURE}', hive_partitioning=1)
        WHERE bbox.xmin < {xmax} AND bbox.xmax > {xmin} AND bbox.ymin < {ymax} AND bbox.ymax > {ymin}
        AND subtype = 'road'""").fetchall()


def build_roads(rows, context_utm):
    features = []
    for road_id, cls, name, geojson in rows:
        if cls in DROP_ROAD_CLASSES:
            continue
        g = shape(json.loads(geojson))
        if to_utm(g).intersects(context_utm):
            features.append(feature(g, {"id": road_id, "class": cls, "name": name}))
    return features


def is_mass_transit_station(tags):
    # Diesel SRT stations (network การรถไฟแห่งประเทศไทย) don't count for BCP clause 37
    return tags.get("railway") == "station" and (
        tags.get("station") in ("subway", "light_rail", "monorail") or tags.get("network") in MASS_TRANSIT_NETWORKS)


def element_geometry(el):
    if el["type"] == "node":
        return Point(el["lon"], el["lat"])
    if "geometry" in el:
        coords = [(p["lon"], p["lat"]) for p in el["geometry"]]
        if len(coords) >= 4 and coords[0] == coords[-1]:
            return shape({"type": "Polygon", "coordinates": [coords]})
        return shape({"type": "LineString", "coordinates": coords})
    if "members" in el:
        parts = [shape({"type": "LineString", "coordinates": [(p["lon"], p["lat"]) for p in m["geometry"]]})
                 for m in el["members"] if m.get("geometry")]
        return unary_union(parts) if parts else None
    return None


def build_transit(raw, search_utm):
    stations, platforms = [], []
    for el in raw["elements"]:
        tags = el.get("tags", {})
        if tags.get("railway") not in ("station", "platform"):
            continue
        geom = element_geometry(el)
        if geom is None or not to_utm(geom).intersects(search_utm):
            continue
        item = (to_utm(geom), geom, el, tags)
        (stations if tags["railway"] == "station" else platforms).append(item)
    kept = [s for s in stations if is_mass_transit_station(s[3])]
    features = [station_feature(s, "station") for s in kept]
    for item in platforms:
        nearest = min(stations, key=lambda s: s[0].distance(item[0]))
        if is_mass_transit_station(nearest[3]) and nearest[0].distance(item[0]) <= PLATFORM_MATCH_M:
            features.append(station_feature(item, "platform", nearest[3]))
    return features


def station_feature(item, kind, station_tags=None):
    _, geom, el, tags = item
    named = station_tags or tags
    return feature(geom, {"osm": f"{el['type']}/{el['id']}", "kind": kind, "name": named.get("name"),
                          "name_en": named.get("name:en"), "network": named.get("network")})


def build_overlays(road_rows):
    features = []
    centre = to_utm(Point(*VICTORY_MONUMENT))
    for ring in HEIGHT_RINGS:
        geom = centre.buffer(ring["radius_m"], 128)
        if ring["inner_m"]:
            geom = geom.difference(centre.buffer(ring["inner_m"], 128))
        features.append(feature(to_wgs(geom), {
            "id": ring["id"], "kind": "height_cap", "max_height_m": ring["max_height_m"],
            "ordinance": "BMA ordinance 2522, Victory Monument surroundings", "confidence": "confirmed"}))
    features.append(feature(to_wgs(centre.buffer(300, 128)), {
        "id": "victory-materials", "kind": "note", "ordinance": "Ministerial regulation 2563, Victory Monument surroundings",
        "note": "Cream walls, dark grey roofs, no reflective cladding", "confidence": "confirmed"}))
    for band in ROAD_BANDS:
        lines = [to_utm(shape(json.loads(g))) for _, _, name, g in road_rows if name == band["road"]]
        if not lines:
            raise RuntimeError(f"no geometry for {band['road']}")
        corridor = unary_union(lines).buffer(CORRIDOR_M)
        features.append(feature(to_wgs(corridor), {**band, "kind": "road_band"}))
    return features


def build_buildings(buildings, context_by_area, out_dir):
    os.makedirs(os.path.join(out_dir, "buildings"), exist_ok=True)
    utm = [(to_utm(shape(f["geometry"])), f["properties"]) for f in buildings["features"]]
    for area, ctx in enumerate(context_by_area):
        features = [feature(to_wgs(g), {"h": p["height_m"], "s": HEIGHT_SOURCE_CODES[p["height_source"]]})
                    for g, p in utm if g.intersects(ctx)]
        write(os.path.join(out_dir, "buildings", f"{area}.geojson"), features)


def area_index(areas_utm, transit):
    stations = [(to_utm(shape(f["geometry"])), f["properties"]) for f in transit if f["properties"]["kind"] == "station"]
    out = []
    for i, z in enumerate(areas_utm):
        nearest = min(stations, key=lambda s: s[0].distance(z.centroid)) if stations else None
        c = to_wgs(z.centroid)
        out.append({"area": i, "centroid": [round(c.x, 6), round(c.y, 6)],
                    "bbox": [round(v, 6) for v in to_wgs(z).bounds], "area_ha": round(z.area / 1e4, 1),
                    "label_station": nearest and (nearest[1]["name_en"] or nearest[1]["name"])})
    return out


def main(src, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    zoning = json.load(open(os.path.join(src, "bkk-zoning-2556.geojson")))
    areas_utm = [make_valid(to_utm(shape(f["geometry"]))) for f in zoning["features"] if f["properties"]["zone"] == ZONE]
    context_by_area = [z.buffer(CONTEXT_M) for z in areas_utm]
    context = unary_union(context_by_area)
    write(os.path.join(out_dir, "zones.geojson"), build_zones(zoning, areas_utm, context))
    planned = json.load(open(os.path.join(src, "bkk-planned-roads-2556.geojson")))
    write(os.path.join(out_dir, "planned-roads.geojson"), build_planned_roads(planned, context))

    road_rows = query_roads(to_wgs(context.buffer(2000)).bounds)
    write(os.path.join(out_dir, "roads.geojson"), build_roads(road_rows, context))
    write(os.path.join(out_dir, "overlays.geojson"), build_overlays(road_rows))

    search = unary_union([z.buffer(STATION_SEARCH_M) for z in areas_utm])
    w, s, e, n = to_wgs(search).bounds
    raw_path = os.path.join(src, "osm-transit-y10.json")
    if not os.path.exists(raw_path):
        bbox = f"{s},{w},{n},{e}"
        raw = overpass(f"""[out:json][timeout:120];(node["railway"="station"]({bbox});
            nwr["railway"="platform"]({bbox});nwr["public_transport"="platform"]({bbox}););out geom tags;""")
        json.dump(raw, open(raw_path, "w"), ensure_ascii=False)
    transit = build_transit(json.load(open(raw_path)), search)
    write(os.path.join(out_dir, "transit.geojson"), transit)

    build_buildings(json.load(open(os.path.join(src, "buildings-y10.geojson"))), context_by_area, out_dir)
    json.dump(area_index(areas_utm, transit), open(os.path.join(out_dir, "areas.json"), "w"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
