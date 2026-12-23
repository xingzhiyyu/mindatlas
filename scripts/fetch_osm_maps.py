#!/usr/bin/env python3
"""
Fetch real OpenStreetMap vector map layers via Overpass API for MindAtlas cities:
Hong Kong, Beijing, Shanghai, Tokyo, Osaka.

Layers fetched per city:
  - coastline (natural=coastline)
  - water (waterway=river, major natural=water)
  - roads (highway=motorway|trunk|primary)
  - railways (railway=rail|subway|light_rail)
  - parks (leisure=park, significant polygons)
  - districts (boundary=administrative)

All output files include OpenStreetMap ODbL attribution metadata.
"""

import json
import math
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

OVERPASS_ENDPOINTS = [
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://overpass-api.de/api/interpreter",
]

OUTPUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "maps")

# Bounding boxes: [south, west, north, east]
CITIES = {
    "hong-kong": {
        "bbox": [22.195, 113.890, 22.460, 114.310],
        "district_admin_level": "6",
        "simplify_deg": 0.00055,
        "road_filter": '["highway"~"^(motorway|trunk|primary)$"]',
        "rail_filter": '["railway"~"^(subway|rail|light_rail)$"]["service"!~"^(yard|siding|spur|crossover)$"]',
        "min_park_bbox": 0.0045,
        "min_water_bbox": 0.006,
    },
    "beijing": {
        "bbox": [39.770, 116.180, 40.080, 116.640],
        "district_admin_level": "6",
        "simplify_deg": 0.001,
        "road_filter": '["highway"="motorway"]["name"]',
        "rail_filter": '["railway"="subway"]["name"]',
        "min_park_bbox": 0.0065,
        "min_water_bbox": 0.006,
    },
    "shanghai": {
        "bbox": [31.060, 121.280, 31.380, 121.740],
        "district_admin_level": "6",
        "simplify_deg": 0.00095,
        "road_filter": '["highway"="motorway"]["name"]',
        "rail_filter": '["railway"="subway"]["name"]',
        "min_park_bbox": 0.0055,
        "min_water_bbox": 0.006,
    },
    "tokyo": {
        "bbox": [35.535, 139.560, 35.805, 139.920],
        "district_admin_level": "7",
        "simplify_deg": 0.00085,
        "road_filter": '["highway"="motorway"]["name"]',
        "rail_filter": '["railway"="subway"]["name"]',
        "min_park_bbox": 0.0045,
        "min_water_bbox": 0.005,
    },
    "osaka": {
        "bbox": [34.560, 135.350, 34.800, 135.640],
        "district_admin_level": "8",
        "simplify_deg": 0.0008,
        "road_filter": '["highway"="motorway"]["name"]',
        "rail_filter": '["railway"="subway"]["name"]',
        "min_park_bbox": 0.004,
        "min_water_bbox": 0.005,
    },
    "guangzhou": {
        "bbox": [22.970, 113.150, 23.260, 113.520],
        "district_admin_level": "6",
        "simplify_deg": 0.00085,
        "road_filter": '["highway"="motorway"]["name"]',
        "rail_filter": '["railway"="subway"]["name"]',
        "min_park_bbox": 0.0055,
        "min_water_bbox": 0.0055,
    },
    "shenzhen": {
        "bbox": [22.460, 113.800, 22.690, 114.280],
        "district_admin_level": "6",
        "simplify_deg": 0.0008,
        "road_filter": '["highway"="motorway"]["name"]',
        "rail_filter": '["railway"="subway"]["name"]',
        "min_park_bbox": 0.005,
        "min_water_bbox": 0.005,
    },
    "chengdu": {
        "bbox": [30.480, 103.900, 30.780, 104.240],
        "district_admin_level": "6",
        "simplify_deg": 0.00085,
        "road_filter": '["highway"="motorway"]["name"]',
        "rail_filter": '["railway"="subway"]["name"]',
        "min_park_bbox": 0.0055,
        "min_water_bbox": 0.0055,
    },
}


def perp_dist(pt, a, b):
    x, y = pt
    x1, y1 = a
    x2, y2 = b
    dx, dy = x2 - x1, y2 - y1
    if dx == 0 and dy == 0:
        return math.hypot(x - x1, y - y1)
    t = max(0.0, min(1.0, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)))
    return math.hypot(x - (x1 + t * dx), y - (y1 + t * dy))


def simplify_rdp(coords, eps):
    if len(coords) <= 2:
        return coords
    stack = [(0, len(coords) - 1)]
    keep = [False] * len(coords)
    keep[0] = True
    keep[-1] = True
    while stack:
        start, end = stack.pop()
        max_d = -1.0
        idx = -1
        a = coords[start]
        b = coords[end]
        for i in range(start + 1, end):
            d = perp_dist(coords[i], a, b)
            if d > max_d:
                max_d = d
                idx = i
        if max_d > eps and idx != -1:
            keep[idx] = True
            stack.append((start, idx))
            stack.append((idx, end))
    return [coords[i] for i in range(len(coords)) if keep[i]]


def round_coords(coords, precision=5):
    return [[round(c[0], precision), round(c[1], precision)] for c in coords]


def bbox_span(coords):
    xs = [c[0] for c in coords]
    ys = [c[1] for c in coords]
    return max(max(xs) - min(xs), max(ys) - min(ys))


def query_overpass(ql, timeout=90):
    data = urllib.parse.urlencode({"data": ql}).encode("utf-8")
    last_err = None
    for attempt in range(len(OVERPASS_ENDPOINTS) * 2):
        url = OVERPASS_ENDPOINTS[attempt % len(OVERPASS_ENDPOINTS)]
        req = urllib.request.Request(
            url,
            data=data,
            headers={
                "User-Agent": "MindAtlas/1.0 (Cognitive Cartography Research App)",
                "Content-Type": "application/x-www-form-urlencoded",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read().decode("utf-8")
                return json.loads(raw)
        except Exception as e:
            last_err = e
            print(f"  [warn] Overpass attempt {attempt+1} on {url} failed: {e}", file=sys.stderr)
            time.sleep(3 + attempt * 2)
    raise RuntimeError(f"All Overpass endpoints failed: {last_err}")


def extract_ways(elements, eps, min_span=0.0, closed_only=False, max_features=600):
    features = []
    seen = set()
    for el in elements:
        if el.get("type") != "way":
            continue
        geom = el.get("geometry")
        if not geom or len(geom) < 2:
            continue
        coords = [[p["lon"], p["lat"]] for p in geom]
        is_closed = coords[0] == coords[-1] and len(coords) >= 4
        if closed_only and not is_closed:
            continue
        span = bbox_span(coords)
        if span < min_span:
            continue
        simp = simplify_rdp(coords, eps)
        if is_closed and len(simp) < 4:
            continue
        if len(simp) < 2:
            continue
        simp = round_coords(simp)
        key = (simp[0][0], simp[0][1], simp[-1][0], simp[-1][1], len(simp))
        if key in seen:
            continue
        seen.add(key)
        tags = el.get("tags", {})
        features.append({
            "span": span,
            "name": tags.get("name:en") or tags.get("name") or "",
            "kind": tags.get("highway") or tags.get("railway") or tags.get("waterway") or tags.get("natural") or tags.get("leisure") or tags.get("boundary") or "",
            "closed": is_closed,
            "coords": simp,
        })
    # Sort largest spans first so truncation keeps major geographic features
    features.sort(key=lambda f: f["span"], reverse=True)
    features = features[:max_features]
    for f in features:
        del f["span"]
    return features


def fetch_city(city_id, cfg):
    s, w, n, e = cfg["bbox"]
    bbox_str = f"{s},{w},{n},{e}"
    eps = cfg["simplify_deg"]
    print(f"\n=== Fetching OSM vector layers for {city_id} ({bbox_str}) ===")

    layers = {}

    # 1. Coastline & Water (rivers + lakes)
    print("  1/4 coastlines & rivers...")
    q_water = f"""
    [out:json][timeout:45];
    (
      way["natural"="coastline"]({bbox_str});
      way["waterway"="river"]["name"]({bbox_str});
      way["natural"="water"]["name"]({bbox_str});
    );
    out geom qt;
    """
    res_water = query_overpass(q_water, timeout=60)
    els = res_water.get("elements", [])
    coast_els = [el for el in els if el.get("tags", {}).get("natural") == "coastline"]
    river_els = [el for el in els if el.get("tags", {}).get("waterway") == "river"]
    lake_els = [el for el in els if el.get("tags", {}).get("natural") == "water"]

    layers["coastlines"] = extract_ways(coast_els, eps * 0.85, min_span=0.002, max_features=350)
    layers["rivers"] = extract_ways(river_els, eps, min_span=0.003, max_features=220)
    layers["waterBodies"] = extract_ways(lake_els, eps * 1.1, min_span=cfg["min_water_bbox"], closed_only=True, max_features=120)
    print(f"     coastlines={len(layers['coastlines'])}, rivers={len(layers['rivers'])}, waterBodies={len(layers['waterBodies'])}")
    time.sleep(1.5)

    # 2. Major roads
    print("  2/4 major roads...")
    q_roads = f"""
    [out:json][timeout:45];
    (
      way{cfg['road_filter']}({bbox_str});
    );
    out geom qt;
    """
    res_roads = query_overpass(q_roads, timeout=60)
    layers["roads"] = extract_ways(res_roads.get("elements", []), eps * 1.15, min_span=0.004, max_features=450)
    print(f"     roads={len(layers['roads'])}")
    time.sleep(1.5)

    # 3. Railways & Metro
    print("  3/4 railways & metro...")
    q_rail = f"""
    [out:json][timeout:45];
    (
      way{cfg['rail_filter']}({bbox_str});
    );
    out geom qt;
    """
    res_rail = query_overpass(q_rail, timeout=60)
    layers["railways"] = extract_ways(res_rail.get("elements", []), eps * 1.1, min_span=0.0035, max_features=380)
    print(f"     railways={len(layers['railways'])}")
    time.sleep(1.5)

    # 4. Parks & Administrative district boundaries
    print("  4/4 parks & district boundaries...")
    q_parks_admin = f"""
    [out:json][timeout:45];
    (
      way["leisure"="park"]["name"]({bbox_str});
      way["boundary"="administrative"]["admin_level"="{cfg['district_admin_level']}"]({bbox_str});
    );
    out geom qt;
    """
    res_pa = query_overpass(q_parks_admin, timeout=60)
    pa_els = res_pa.get("elements", [])
    park_els = [el for el in pa_els if el.get("tags", {}).get("leisure") == "park"]
    admin_ways = [el for el in pa_els if el.get("type") == "way" and el.get("tags", {}).get("boundary") == "administrative"]

    # Also extract outer member ways from administrative relations
    for el in pa_els:
        if el.get("type") == "relation" and el.get("tags", {}).get("boundary") == "administrative":
            rname = el.get("tags", {}).get("name:en") or el.get("tags", {}).get("name") or ""
            for m in el.get("members", []):
                if m.get("type") == "way" and m.get("geometry"):
                    admin_ways.append({
                        "type": "way",
                        "geometry": m["geometry"],
                        "tags": {"boundary": "administrative", "name": rname},
                    })

    layers["parks"] = extract_ways(park_els, eps * 1.2, min_span=cfg["min_park_bbox"], closed_only=True, max_features=140)
    layers["districts"] = extract_ways(admin_ways, eps * 1.3, min_span=0.005, max_features=260)
    print(f"     parks={len(layers['parks'])}, districts={len(layers['districts'])}")

    payload = {
        "cityId": city_id,
        "bbox": cfg["bbox"],
        "attribution": "© OpenStreetMap contributors",
        "license": "ODbL 1.0 (https://opendatacommons.org/licenses/odbl/)",
        "source": "OpenStreetMap via Overpass API",
        "fetchedAt": datetime.now(timezone.utc).isoformat(),
        "layers": layers,
    }

    os.makedirs(OUTPUT_DIR, exist_ok=True)
    out_path = os.path.join(OUTPUT_DIR, f"{city_id}.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    size_kb = os.path.getsize(out_path) / 1024
    print(f"  -> Wrote {out_path} ({size_kb:.1f} KB)")


def main():
    targets = sys.argv[1:] if len(sys.argv) > 1 else list(CITIES.keys())
    for cid in targets:
        if cid not in CITIES:
            print(f"Unknown city: {cid}", file=sys.stderr)
            sys.exit(1)
        fetch_city(cid, CITIES[cid])
        time.sleep(2)


if __name__ == "__main__":
    main()
