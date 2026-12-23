#!/usr/bin/env python3
"""
Fetch continuous, gap-free official metro/subway geometries from OpenStreetMap
route relations (relation["route"="subway"]) and stitch contiguous track segments
for each city, updating layers.railways in public/maps/<city>.json.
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

CITY_METRO_QUERIES = {
    "hong-kong": {
        "bbox": [22.195, 113.890, 22.460, 114.310],
        "route_filter": 'relation["route"~"^(subway|train)$"]["network"~"MTR",i]',
        "simplify_deg": 0.00045,
    },
    "beijing": {
        "bbox": [39.770, 116.180, 40.080, 116.640],
        "route_filter": 'relation["route"="subway"]',
        "simplify_deg": 0.00065,
    },
    "shanghai": {
        "bbox": [31.060, 121.280, 31.380, 121.740],
        "route_filter": 'relation["route"="subway"]',
        "simplify_deg": 0.00065,
    },
    "tokyo": {
        "bbox": [35.535, 139.560, 35.805, 139.920],
        "route_filter": 'relation["route"="subway"]',
        "simplify_deg": 0.00055,
    },
    "osaka": {
        "bbox": [34.560, 135.350, 34.800, 135.640],
        "route_filter": 'relation["route"="subway"]',
        "simplify_deg": 0.00055,
    },
    "guangzhou": {
        "bbox": [22.970, 113.150, 23.260, 113.520],
        "route_filter": 'relation["route"="subway"]',
        "simplify_deg": 0.0006,
    },
    "shenzhen": {
        "bbox": [22.460, 113.800, 22.690, 114.280],
        "route_filter": 'relation["route"="subway"]',
        "simplify_deg": 0.00055,
    },
    "chengdu": {
        "bbox": [30.480, 103.900, 30.780, 104.240],
        "route_filter": 'relation["route"="subway"]',
        "simplify_deg": 0.0006,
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


def clip_polyline_to_bbox(coords, bbox):
    """Keep sub-segments intersecting the padded city bbox."""
    s, w, n, e = bbox
    pad = 0.03
    out = []
    cur = []
    for pt in coords:
        inside = (w - pad <= pt[0] <= e + pad) and (s - pad <= pt[1] <= n + pad)
        if inside:
            cur.append(pt)
        else:
            if len(cur) >= 2:
                out.append(cur)
            cur = []
    if len(cur) >= 2:
        out.append(cur)
    return out


def stitch_segments(segments, tol=0.0008):
    """Greedily stitch track segments whose endpoints lie within tol degrees (~80m)."""
    remaining = [list(seg) for seg in segments if len(seg) >= 2]
    merged = []

    while remaining:
        chain = remaining.pop(0)
        changed = True
        while changed:
            changed = False
            c_start = chain[0]
            c_end = chain[-1]
            best_idx = -1
            best_mode = None
            best_d = tol

            for idx, seg in enumerate(remaining):
                s0, s1 = seg[0], seg[-1]
                d_ee = math.hypot(c_end[0] - s0[0], c_end[1] - s0[1])
                if d_ee < best_d:
                    best_d, best_idx, best_mode = d_ee, idx, "end_start"
                d_er = math.hypot(c_end[0] - s1[0], c_end[1] - s1[1])
                if d_er < best_d:
                    best_d, best_idx, best_mode = d_er, idx, "end_end"
                d_ss = math.hypot(c_start[0] - s1[0], c_start[1] - s1[1])
                if d_ss < best_d:
                    best_d, best_idx, best_mode = d_ss, idx, "start_end"
                d_sr = math.hypot(c_start[0] - s0[0], c_start[1] - s0[1])
                if d_sr < best_d:
                    best_d, best_idx, best_mode = d_sr, idx, "start_start"

            if best_idx != -1:
                seg = remaining.pop(best_idx)
                if best_mode == "end_start":
                    chain.extend(seg[1:])
                elif best_mode == "end_end":
                    chain.extend(list(reversed(seg))[1:])
                elif best_mode == "start_end":
                    chain = seg[:-1] + chain
                elif best_mode == "start_start":
                    chain = list(reversed(seg))[:-1] + chain
                changed = True

        merged.append(chain)
    return merged


def query_overpass(ql, timeout=65):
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


def fetch_metro_for_city(city_id):
    cfg = CITY_METRO_QUERIES[city_id]
    s, w, n, e = cfg["bbox"]
    bbox_str = f"{s},{w},{n},{e}"
    print(f"\n=== Fetching continuous OSM subway route relations for {city_id} ===")

    ql = f"""
    [out:json][timeout:55];
    (
      {cfg['route_filter']}({bbox_str});
    );
    out geom qt;
    """
    res = query_overpass(ql)
    rels = [el for el in res.get("elements", []) if el.get("type") == "relation"]
    print(f"  received {len(rels)} route relations")

    # Group by canonical line key (ref or name, keeping ONE direction per bidirectional pair to avoid double-drawing)
    # Wait: if a line has branches (like Line 4 or Line 14), merging all unique way IDs per line ref/name keeps every branch without duplicates!
    lines_by_key = {}
    for rel in rels:
        tags = rel.get("tags", {})
        name = tags.get("name:en") or tags.get("name") or tags.get("ref") or ""
        ref = tags.get("ref") or ""
        colour = tags.get("colour") or tags.get("color") or ""

        # Skip light rail / monorail if accidentally matched
        if "light rail" in name.lower():
            continue

        # Normalize key so inbound & outbound directions of the same line merge into one bucket
        base_name = name.split(":")[0].split("(")[0].split("（")[0].strip()
        key = (ref.strip().lower() if ref.strip() else base_name.lower()) or str(rel["id"])

        bucket = lines_by_key.setdefault(key, {
            "name": base_name or name,
            "colour": colour,
            "way_ids": set(),
            "segments": [],
        })
        if not bucket["colour"] and colour:
            bucket["colour"] = colour
        if len(base_name) > len(bucket["name"]):
            bucket["name"] = base_name

        # Pick only the FIRST direction's ways if an identical opposite-track relation already contributed >= 80% overlapping bbox,
        # OR deduplicate by way ref + spatial grid so parallel twin tunnels don't double-draw!
        for m in rel.get("members", []):
            if m.get("type") != "way":
                continue
            role = m.get("role", "")
            if role in ("platform", "stop", "platform_entry_only", "platform_exit_only", "stop_entry_only", "stop_exit_only"):
                continue
            geom = m.get("geometry")
            if not geom or len(geom) < 2:
                continue
            wid = m.get("ref")
            if wid in bucket["way_ids"]:
                continue
            bucket["way_ids"].add(wid)
            coords = [[p["lon"], p["lat"]] for p in geom]
            for clipped in clip_polyline_to_bbox(coords, cfg["bbox"]):
                bucket["segments"].append(clipped)

    features = []
    eps = cfg["simplify_deg"]
    for key, bucket in lines_by_key.items():
        if not bucket["segments"]:
            continue
        # Deduplicate twin parallel tracks by rounding midpoint to ~220m grid (~0.002 deg)
        deduped = []
        seen_mids = set()
        for seg in bucket["segments"]:
            mid = seg[len(seg) // 2]
            p0, p1 = seg[0], seg[-1]
            # Quantized unordered endpoint+midpoint signature to skip reverse/parallel twin track
            a_q = (round(p0[0], 3), round(p0[1], 3))
            b_q = (round(p1[0], 3), round(p1[1], 3))
            m_q = (round(mid[0], 3), round(mid[1], 3))
            sig = (min(a_q, b_q), max(a_q, b_q), m_q)
            if sig in seen_mids:
                continue
            seen_mids.add(sig)
            deduped.append(seg)

        stitched = stitch_segments(deduped, tol=0.0012)
        for chain in stitched:
            simp = simplify_rdp(chain, eps)
            if len(simp) < 2:
                continue
            rounded = [[round(c[0], 5), round(c[1], 5)] for c in simp]
            feat = {
                "name": bucket["name"],
                "kind": "subway",
                "closed": rounded[0] == rounded[-1] and len(rounded) >= 4,
                "coords": rounded,
            }
            if bucket["colour"]:
                feat["color"] = bucket["colour"]
            features.append(feat)

    print(f"  -> {len(lines_by_key)} metro lines stitched into {len(features)} continuous polylines")

    map_path = os.path.join(MAPS_DIR, f"{city_id}.json")
    with open(map_path, "r", encoding="utf-8") as f:
        city_map = json.load(f)

    city_map["layers"]["railways"] = features
    with open(map_path, "w", encoding="utf-8") as f:
        json.dump(city_map, f, ensure_ascii=False, separators=(",", ":"))
    size_kb = os.path.getsize(map_path) / 1024
    print(f"  -> Updated {map_path} ({size_kb:.1f} KB)")


def main():
    targets = sys.argv[1:] if len(sys.argv) > 1 else list(CITY_METRO_QUERIES.keys())
    for cid in targets:
        fetch_metro_for_city(cid)
        time.sleep(1.5)


if __name__ == "__main__":
    main()
