"""Download the official BCP 2556 layers from the BMA City Planning ArcGIS service.
Saves raw Esri JSON (native EPSG:32647 and EPSG:4326) so the files are auditable.
Usage: python fetch_bma_zoning.py <out_dir>"""
import json
import os
import sys
import time
import urllib.parse
import urllib.request

# The server resets https connections; plain http works (public data, no secrets).
SERVICE = "http://3d-cpd.bangkok.go.th/ArcGIS/rest/services/DOL/LupDolWms/MapServer"
LAYERS = {0: "planned-roads", 1: "zoning"}
BATCH = 100
RETRIES = 4


def get_json(url, params=None):
    body = urllib.parse.urlencode({**(params or {}), "f": "json"}).encode()
    for attempt in range(RETRIES):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=body), timeout=120) as resp:
                data = json.load(resp)
            if "error" in data:
                raise RuntimeError(f"{url}: {data['error']}")
            return data
        except Exception as exc:
            print(f"attempt {attempt + 1} failed: {exc}", file=sys.stderr)
            time.sleep(5 * (attempt + 1))
    raise RuntimeError(f"giving up on {url}")


def fetch_layer(layer_id, out_sr):
    url = f"{SERVICE}/{layer_id}/query"
    ids = sorted(get_json(url, {"where": "1=1", "returnIdsOnly": "true"})["objectIds"])
    features, meta = [], None
    for start in range(0, len(ids), BATCH):
        params = {"objectIds": ",".join(map(str, ids[start:start + BATCH])),
                  "outFields": "*", "returnGeometry": "true"}
        if out_sr:
            params["outSR"] = out_sr
        page = get_json(url, params)
        meta = meta or {k: v for k, v in page.items() if k != "features"}
        features += page["features"]
    if len(features) != len(ids):
        raise RuntimeError(f"layer {layer_id}: got {len(features)} of {len(ids)} features")
    return {**meta, "features": features}


def main(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    save = lambda name, data: json.dump(data, open(os.path.join(out_dir, name), "w"), ensure_ascii=False)
    save("service.json", get_json(SERVICE))
    for layer_id, name in LAYERS.items():
        save(f"{name}-layer.json", get_json(f"{SERVICE}/{layer_id}"))
        for sr in ("32647", "4326"):
            data = fetch_layer(layer_id, sr)
            save(f"{name}-{sr}.esri.json", data)
            print(f"layer {layer_id} ({name}) EPSG:{sr}: {len(data['features'])} features")


if __name__ == "__main__":
    main(sys.argv[1])
