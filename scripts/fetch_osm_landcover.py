#!/usr/bin/env python3
"""
Fetch real OpenStreetMap landcover, wide river polygons, and stitched coastal land polygons
for MindAtlas cities, adding:
  - layers.landPolygons: closed land polygons derived from OSM natural=coastline (left=land rule)
  - layers.waterBodies: enriched with wide river & lake polygons (including relation water=river)
  - layers.landcover: typed polygons with kind in {'forest', 'commercial', 'campus', 'industrial'}

All existing layers (coastlines, rivers, roads, stitched railways, parks, districts) are preserved.
"""

import json
import math
import os
import sys
import time
import urllib.parse
import urllib.request

OVERPASS_ENDPOINTS = [
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
]

MAPS_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "maps")

COASTAL_CITIES = {"hong-kong", "shenzhen", "tokyo", "osaka"}

CITY_BBOXES = {
    "hong-kong": [22.195, 113.890, 22.460, 114.310],
    "beijing": [39.770, 116.180, 40.080, 116.640],
    "shanghai": [31.060, 121.280, 31.380, 121.740],
    "guangzhou": [22.970, 113.150, 23.260, 113.520],
    "shenzhen": [22.460, 113.800, 22.690, 114.280],
    "chengdu": [30.480, 103.900, 30.780, 104.240],
    "tokyo": [35.535, 139.560, 35.805, 139.920],
    "osaka": [34.560, 135.350, 34.800, 135.640],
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
        a, b = coords[start], coords[end]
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


def bbox_span(coords):
    xs = [c[0] for c in coords]
    ys = [c[1] for c in coords]
    return max(max(xs) - min(xs), max(ys) - min(ys))


def signed_area(ring):
    a = 0.0
    n = len(ring)
    for i in range(n - 1):
        a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
    return 0.5 * a


def query_overpass(ql, timeout=75):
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
                return json.loads(resp.read().decode("utf-8"))
        except Exception as e:
            last_err = e
            print(f"  [warn] attempt {attempt+1} on {url} failed: {e}", file=sys.stderr)
            time.sleep(2 + attempt * 2)
    raise RuntimeError(f"Overpass failed: {last_err}")


def stitch_directed_chains(ways, tol=0.0005):
    """
    Stitch OSM directed coastline ways preserving direction (land on left, sea on right).
    Returns list of closed rings and open chains.
    """
    remaining = [list(w) for w in ways if len(w) >= 2]
    chains = []
    while remaining:
        chain = remaining.pop(0)
        changed = True
        while changed:
            changed = False
            # Stop if already closed
            if math.hypot(chain[0][0] - chain[-1][0], chain[0][1] - chain[-1][1]) < tol and len(chain) >= 4:
                break
            c_end = chain[-1]
            c_start = chain[0]
            best_idx = -1
            best_mode = None
            best_d = tol
            for i, seg in enumerate(remaining):
                d_end = math.hypot(c_end[0] - seg[0][0], c_end[1] - seg[0][1])
                if d_end < best_d:
                    best_d, best_idx, best_mode = d_end, i, "append"
                d_start = math.hypot(seg[-1][0] - c_start[0], seg[-1][1] - c_start[1])
                if d_start < best_d:
                    best_d, best_idx, best_mode = d_start, i, "prepend"
            if best_idx != -1:
                seg = remaining.pop(best_idx)
                if best_mode == "append":
                    chain.extend(seg[1:])
                else:
                    chain = seg[:-1] + chain
                changed = True
        chains.append(chain)
    return chains


def stitch_undirected_rings(ways, tol=0.0008):
    """Stitch relation outer ways into closed polygons."""
    remaining = [list(w) for w in ways if len(w) >= 2]
    rings = []
    while remaining:
        chain = remaining.pop(0)
        changed = True
        while changed:
            changed = False
            if len(chain) >= 4 and math.hypot(chain[0][0] - chain[-1][0], chain[0][1] - chain[-1][1]) < tol:
                break
            c_end = chain[-1]
            c_start = chain[0]
            best_idx = -1
            best_mode = None
            best_d = tol
            for i, seg in enumerate(remaining):
                for mode, d in [
                    ("es", math.hypot(c_end[0] - seg[0][0], c_end[1] - seg[0][1])),
                    ("ee", math.hypot(c_end[0] - seg[-1][0], c_end[1] - seg[-1][1])),
                    ("se", math.hypot(c_start[0] - seg[-1][0], c_start[1] - seg[-1][1])),
                    ("ss", math.hypot(c_start[0] - seg[0][0], c_start[1] - seg[0][1])),
                ]:
                    if d < best_d:
                        best_d, best_idx, best_mode = d, i, mode
            if best_idx != -1:
                seg = remaining.pop(best_idx)
                if best_mode == "es":
                    chain.extend(seg[1:])
                elif best_mode == "ee":
                    chain.extend(list(reversed(seg))[1:])
                elif best_mode == "se":
                    chain = seg[:-1] + chain
                elif best_mode == "ss":
                    chain = list(reversed(seg))[:-1] + chain
                changed = True
        if len(chain) >= 4 and math.hypot(chain[0][0] - chain[-1][0], chain[0][1] - chain[-1][1]) < 0.005:
            chain[-1] = chain[0]
            rings.append(chain)
    return rings


def build_coastal_land_polygons(bbox, eps):
    """
    Fetch raw natural=coastline ways in a slightly padded bbox and reconstruct
    closed land polygons using OSM's counter-clockwise (land-on-left) orientation.
    """
    s, w, n, e = bbox
    pad = 0.09
    ps, pw, pn, pe = s - pad, w - pad, n + pad, e + pad
    ql = f"""
    [out:json][timeout:55];
    way["natural"="coastline"]({ps},{pw},{pn},{pe});
    out geom qt;
    """
    res = query_overpass(ql)
    raw_ways = []
    for el in res.get("elements", []):
        if el.get("type") == "way" and el.get("geometry"):
            raw_ways.append([[p["lon"], p["lat"]] for p in el["geometry"]])

    chains = stitch_directed_chains(raw_ways, tol=0.0008)

    closed_islands = []
    open_chains = []
    for ch in chains:
        if len(ch) < 3:
            continue
        if math.hypot(ch[0][0] - ch[-1][0], ch[0][1] - ch[-1][1]) < 0.002 and len(ch) >= 4:
            ch[-1] = ch[0]
            # In OSM, land islands are CCW (positive signed area); water holes are CW
            if signed_area(ch) > 0:
                closed_islands.append(ch)
        else:
            open_chains.append(ch)

    # Project open coastline endpoints onto the exact fetched bbox perimeter (CCW parameter 0..4)
    # so open mainland chains close cleanly right along the perimeter without protruding strips.
    bs, bw, bn, be = ps, pw, pn, pe
    corners = [(bw, bs), (be, bs), (be, bn), (bw, bn)]

    def project_to_box(pt):
        x, y = pt
        dists = [
            (abs(y - bs), 0, max(0.0, min(1.0, (x - bw) / (be - bw)))),        # south edge: 0..1
            (abs(x - be), 1, max(0.0, min(1.0, (y - bs) / (bn - bs)))),        # east edge:  1..2
            (abs(y - bn), 2, max(0.0, min(1.0, (be - x) / (be - bw)))),        # north edge: 2..3
            (abs(x - bw), 3, max(0.0, min(1.0, (bn - y) / (bn - bs)))),        # west edge:  3..4
        ]
        _, edge, frac = min(dists, key=lambda d: d[0])
        if edge == 0:
            bp = [bw + frac * (be - bw), bs]
        elif edge == 1:
            bp = [be, bs + frac * (bn - bs)]
        elif edge == 2:
            bp = [be - frac * (be - bw), bn]
        else:
            bp = [bw, bn - frac * (bn - bs)]
        return edge + frac, bp

    # Keep significant open chains that cross/touch the city bbox
    valid_open = []
    for ch in open_chains:
        if bbox_span(ch) < 0.015:
            continue
        t_start, p_start = project_to_box(ch[0])
        t_end, p_end = project_to_box(ch[-1])
        valid_open.append({
            "coords": [p_start] + ch + [p_end],
            "t_start": t_start,
            "t_end": t_end,
            "used": False,
        })

    # Walk CCW around the outer box from each chain's end to the next chain's start (land is on left!)
    mainland_polys = []
    if valid_open:
        for idx, item in enumerate(valid_open):
            if item["used"]:
                continue
            poly = []
            cur_idx = idx
            guard = 0
            while not valid_open[cur_idx]["used"] and guard < len(valid_open) + 2:
                guard += 1
                cur = valid_open[cur_idx]
                cur["used"] = True
                poly.extend(cur["coords"])
                t_from = cur["t_end"]

                # Find next chain whose t_start is immediately after t_from going CCW (increasing t mod 4)
                best_next = -1
                best_delta = 5.0
                for j, cand in enumerate(valid_open):
                    delta = (cand["t_start"] - t_from) % 4.0
                    if delta < 1e-6:
                        delta = 4.0
                    if delta < best_delta:
                        best_delta = delta
                        best_next = j

                # Add outer box corners passed while walking CCW from t_from to t_to
                t_to = valid_open[best_next]["t_start"]
                steps = int(math.floor((t_from % 4.0)))
                rem = best_delta
                t_cursor = t_from % 4.0
                for _ in range(4):
                    next_corner_t = math.floor(t_cursor) + 1.0
                    step_d = next_corner_t - t_cursor
                    if step_d < rem - 1e-6:
                        c_idx = int(next_corner_t) % 4
                        poly.append(list(corners[c_idx]))
                        rem -= step_d
                        t_cursor = next_corner_t % 4.0
                    else:
                        break

                if best_next == idx:
                    break
                cur_idx = best_next

            if len(poly) >= 4:
                poly.append(poly[0])
                if signed_area(poly) > 0:
                    mainland_polys.append(poly)

    out = []
    for ring in mainland_polys + closed_islands:
        if bbox_span(ring) < 0.004:
            continue
        simp = simplify_rdp(ring, eps)
        if len(simp) < 4:
            continue
        simp[-1] = simp[0]
        rounded = [[round(c[0], 5), round(c[1], 5)] for c in simp]
        out.append({
            "name": "",
            "kind": "land",
            "closed": True,
            "coords": rounded,
        })
    return out


def fetch_landcover_for_city(city_id):
    bbox = CITY_BBOXES[city_id]
    s, w, n, e = bbox
    bbox_str = f"{s},{w},{n},{e}"
    eps = 0.00075
    print(f"\n=== Fetching landcover & water polygons for {city_id} ===")

    # 1. Land polygons for coastal cities (sea vs land coloring!)
    land_polygons = []
    if city_id in COASTAL_CITIES:
        print("  1/3 stitching coastal land polygons...")
        land_polygons = build_coastal_land_polygons(bbox, eps * 0.85)
        print(f"     landPolygons={len(land_polygons)}")
        time.sleep(1.2)
    else:
        print("  1/3 inland city (skip ocean/land split)")

    # 2. Enriched wide water polygons (including relation riverbanks like Huangpu / Pearl River!)
    print("  2/3 wide river & lake water polygons...")
    q_water = f"""
    [out:json][timeout:55];
    (
      way["natural"="water"]["water"~"^(river|lake|reservoir|canal|basin|lagoon)$"]({bbox_str});
      way["natural"="water"]["name"]({bbox_str});
      relation["natural"="water"]["water"~"^(river|lake|reservoir|canal|basin)$"]({bbox_str});
    );
    out geom qt;
    """
    res_w = query_overpass(q_water)
    water_polys = []
    for el in res_w.get("elements", []):
        if el.get("type") == "way" and el.get("geometry"):
            coords = [[p["lon"], p["lat"]] for p in el["geometry"]]
            if len(coords) >= 4 and coords[0] == coords[-1] and bbox_span(coords) >= 0.004:
                simp = simplify_rdp(coords, eps)
                if len(simp) >= 4:
                    simp[-1] = simp[0]
                    water_polys.append({
                        "span": bbox_span(coords),
                        "name": el.get("tags", {}).get("name:en") or el.get("tags", {}).get("name") or "",
                        "kind": el.get("tags", {}).get("water") or "water",
                        "closed": True,
                        "coords": [[round(c[0], 5), round(c[1], 5)] for c in simp],
                    })
        elif el.get("type") == "relation":
            outer_ways = []
            for m in el.get("members", []):
                if m.get("type") == "way" and m.get("role", "outer") in ("outer", "") and m.get("geometry"):
                    outer_ways.append([[p["lon"], p["lat"]] for p in m["geometry"]])
            rname = el.get("tags", {}).get("name:en") or el.get("tags", {}).get("name") or ""
            rkind = el.get("tags", {}).get("water") or "water"
            for ring in stitch_undirected_rings(outer_ways):
                if bbox_span(ring) < 0.005:
                    continue
                simp = simplify_rdp(ring, eps)
                if len(simp) >= 4:
                    simp[-1] = simp[0]
                    water_polys.append({
                        "span": bbox_span(ring),
                        "name": rname,
                        "kind": rkind,
                        "closed": True,
                        "coords": [[round(c[0], 5), round(c[1], 5)] for c in simp],
                    })

    water_polys.sort(key=lambda f: f["span"], reverse=True)
    water_polys = water_polys[:130]
    for f in water_polys:
        del f["span"]
    print(f"     waterBodies={len(water_polys)}")
    time.sleep(1.2)

    # 3. Typed landcover polygons: forest/wood, commercial/retail, university campus, industrial/airport
    print("  3/3 typed landcover (forest, commercial, campus, industrial/airport)...")
    q_lc = f"""
    [out:json][timeout:55];
    (
      way["natural"="wood"]({bbox_str});
      way["landuse"="forest"]({bbox_str});
      way["leisure"="nature_reserve"]({bbox_str});
      way["landuse"~"^(commercial|retail)$"]({bbox_str});
      way["amenity"="university"]({bbox_str});
      way["aeroway"="aerodrome"]({bbox_str});
      way["landuse"="industrial"]({bbox_str});
    );
    out geom qt;
    """
    res_lc = query_overpass(q_lc)
    buckets = {"forest": [], "commercial": [], "campus": [], "industrial": []}
    min_spans = {"forest": 0.005, "commercial": 0.0032, "campus": 0.0038, "industrial": 0.0055}
    max_counts = {"forest": 85, "commercial": 75, "campus": 45, "industrial": 65}

    for el in res_lc.get("elements", []):
        if el.get("type") != "way" or not el.get("geometry"):
            continue
        coords = [[p["lon"], p["lat"]] for p in el["geometry"]]
        if len(coords) < 4 or coords[0] != coords[-1]:
            continue
        tags = el.get("tags", {})
        if tags.get("natural") == "wood" or tags.get("landuse") == "forest" or tags.get("leisure") == "nature_reserve":
            kind = "forest"
        elif tags.get("amenity") == "university":
            kind = "campus"
        elif tags.get("aeroway") == "aerodrome" or tags.get("landuse") == "industrial":
            kind = "industrial"
        elif tags.get("landuse") in ("commercial", "retail"):
            kind = "commercial"
        else:
            continue

        sp = bbox_span(coords)
        if sp < min_spans[kind]:
            continue
        simp = simplify_rdp(coords, eps * 1.15)
        if len(simp) < 4:
            continue
        simp[-1] = simp[0]
        buckets[kind].append({
            "span": sp,
            "name": tags.get("name:en") or tags.get("name") or "",
            "kind": kind,
            "closed": True,
            "coords": [[round(c[0], 5), round(c[1], 5)] for c in simp],
        })

    landcover = []
    for kind in ("forest", "industrial", "campus", "commercial"):
        items = sorted(buckets[kind], key=lambda f: f["span"], reverse=True)[: max_counts[kind]]
        for f in items:
            del f["span"]
            landcover.append(f)

    counts_str = ", ".join(f"{k}={sum(1 for x in landcover if x['kind']==k)}" for k in ("forest", "commercial", "campus", "industrial"))
    print(f"     landcover: {counts_str}")

    # Merge into existing city map JSON cleanly
    map_path = os.path.join(MAPS_DIR, f"{city_id}.json")
    with open(map_path, "r", encoding="utf-8") as f:
        city_map = json.load(f)

    city_map["hasOcean"] = city_id in COASTAL_CITIES and len(land_polygons) > 0
    if land_polygons:
        city_map["layers"]["landPolygons"] = land_polygons
    if water_polys:
        city_map["layers"]["waterBodies"] = water_polys
    city_map["layers"]["landcover"] = landcover

    with open(map_path, "w", encoding="utf-8") as f:
        json.dump(city_map, f, ensure_ascii=False, separators=(",", ":"))
    size_kb = os.path.getsize(map_path) / 1024
    print(f"  -> Updated {map_path} ({size_kb:.1f} KB)")


def main():
    targets = sys.argv[1:] if len(sys.argv) > 1 else list(CITY_BBOXES.keys())
    for cid in targets:
        fetch_landcover_for_city(cid)
        time.sleep(1.5)


if __name__ == "__main__":
    main()
