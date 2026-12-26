#!/usr/bin/env python3
"""
Build complete, administrative-boundary-clipped OpenStreetMap vector maps for all 8 MindAtlas cities.

Scope per city (matching user specification):
  - Full city administrative silhouette:
      * hong-kong : All 18 districts of Hong Kong SAR (coastal with ocean + clipped HK land polygons)
      * shenzhen  : All 10 districts of Shenzhen (9 OSM relations incl. Dapeng, land-clipped coast)
      * shanghai  : All 16 districts of Shanghai (Mainland + Chongming/Changxing/Hengsha, exclaves removed)
      * tokyo     : All 23 Special Wards of Tokyo + Musashino (covers Kichijoji landmark; coastal Tokyo Bay)
      * osaka     : All 24 Wards of Osaka City + Toyonaka + Suita + Sakai-ku (covers all landmarks; coastal Osaka Bay)
  - Core urban administrative districts (megacities >100km municipal span):
      * beijing   : Core 6 urban districts (Dongcheng/Xicheng/Chaoyang/Haidian/Fengtai/Shijingshan) + Tongzhou + Daxing
      * guangzhou : Core 7 urban districts (Yuexiu/Haizhu/Liwan/Tianhe/Baiyun/Huangpu/Panyu)
      * chengdu   : Core 5 urban districts (Jinjiang/Qingyang/Jinniu/Wuhou/Chenghua) + Shuangliu + Pidu

Outputs public/maps/<cityId>.json with:
  - layers.boundary     : Closed outer administrative silhouette polygon(s) (MultiPolygon rings)
  - layers.districts    : Closed individual administrative district polygon(s)
  - layers.landPolygons : Closed land polygons clipped strictly to layers.boundary (for coastal cities)
  - layers.landcover    : forest, commercial, campus, industrial polygons clipped to boundary
  - layers.parks        : urban parks clipped to boundary
  - layers.waterBodies  : wide rivers & lakes clipped to boundary
  - layers.rivers       : major waterways clipped to boundary
  - layers.coastlines   : coastlines clipped to boundary
  - layers.roads        : motorway + trunk (+ primary where concise) clipped to boundary
  - layers.railways     : stitched continuous colored subway routes (preserving official colors) clipped to boundary

All output files include OpenStreetMap ODbL 1.0 attribution.
"""

import json
import math
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone

from shapely.geometry import LineString, MultiLineString, MultiPolygon, Point, Polygon, box
from shapely.ops import linemerge, polygonize, unary_union
from shapely.validation import make_valid

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAPS_DIR = os.path.join(ROOT_DIR, "public", "maps")
CACHE_DIR = os.path.join(ROOT_DIR, "scripts", ".osm_cache")

OVERPASS_ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
]

# City administrative definitions using verified OSM relation IDs
CITY_SPECS = {
    "hong-kong": {
        "has_ocean": True,
        "clip_boundary_to_land": False,  # Keep tight HK SAR maritime border around islands + harbour
        "keep_box": [22.13, 113.81, 22.575, 114.51],
        "simplify_admin": 0.0007,
        "simplify_detail": 0.0006,
        "relations": [
            2558879, 2558880, 2558881, 2558883,
            2670978, 2800200, 2800201, 2800276, 2800277,
            7351646, 8189562, 8191142, 8368100, 8477820,
            8480494, 8480823, 9159733, 9159737,
        ],
        "road_kinds": "motorway|trunk|primary",
        "min_road_span": 0.005,
        "max_roads": 480,
        "min_park_area": 0.000015,
        "min_water_area": 0.000025,
    },
    "shenzhen": {
        "has_ocean": False,  # Exact Shenzhen land + coastal silhouette (no 80km South China Sea box)
        "clip_boundary_to_land": True,
        "keep_box": [22.43, 113.73, 22.875, 114.64],
        "simplify_admin": 0.0009,
        "simplify_detail": 0.0008,
        "relations": [
            5664195, 5664191, 5664194, 5663273,
            5664101, 5664193, 5664102, 4590423, 5664192,
        ],
        "road_kinds": "motorway|trunk",
        "min_road_span": 0.006,
        "max_roads": 520,
        "min_park_area": 0.00002,
        "min_water_area": 0.00003,
    },
    "shanghai": {
        "has_ocean": False,  # Exact Shanghai 16-district land silhouette (Mainland + Chongming/Changxing/Hengsha)
        "clip_boundary_to_land": True,
        "keep_box": [30.65, 120.84, 31.89, 122.02],  # Excludes Jiangsu/Anhui farm exclaves & far sea reefs
        "simplify_admin": 0.0011,
        "simplify_detail": 0.0010,
        "relations": [
            371650, 398348, 398350, 398351, 398353, 398374, 398886, 398899,
            1278188, 1278189, 1673543, 3292750, 3292751, 3292756, 3292760, 3293722,
        ],
        "road_kinds": "motorway|trunk",
        "min_road_span": 0.008,
        "max_roads": 540,
        "min_park_area": 0.000025,
        "min_water_area": 0.00004,
    },
    "tokyo": {
        "has_ocean": True,  # Full Mainland Tokyo Metropolis (23 wards + Tama 26 cities + 3 towns + 1 village)
        "clip_boundary_to_land": False,
        "keep_box": [35.47, 138.93, 35.91, 139.93],
        "cache_ver": "v2",
        "simplify_admin": 0.0011,
        "simplify_detail": 0.0009,
        "relations": [
            1543055, 1543056, 1758858, 1758878, 1758888, 1758891, 1758897,
            1758936, 1758947, 1759474, 1759475, 1759477, 1759506, 1760038,
            1760040, 1760078, 1760119, 1760124, 1761717, 1761718, 1761742,
            1761743, 1761771, 1761804, 1761820, 1761834, 3554015, 3554304,
            3807613, 5100276, 5299311, 5301344, 5301345, 5301346, 5301559,
            5301639, 5301640, 5301641, 5301642, 5301643, 5301789, 5301790,
            5302157, 5302158, 5302159, 5302160, 5302161, 5302326, 5302327,
            5302328, 5302329, 5302330, 5303898,
        ],
        "road_kinds": "motorway|trunk",
        "min_road_span": 0.007,
        "max_roads": 640,
        "min_park_area": 0.000018,
        "min_water_area": 0.00003,
    },
    "osaka": {
        "has_ocean": True,  # Full Osaka Prefecture (all 43 municipalities incl. Osaka City, Sakai, Kansai Airport)
        "clip_boundary_to_land": False,
        "keep_box": [34.26, 135.02, 35.06, 135.76],
        "cache_ver": "v2",
        "simplify_admin": 0.0011,
        "simplify_detail": 0.0009,
        "relations": [
            357786, 357789, 357872, 357873, 357884, 358609, 358662, 358663,
            358672, 358673, 358674, 358685, 358686, 358690, 358691, 358692,
            358693, 358694, 358696, 358711, 358752, 358753, 358754, 358755,
            358759, 358768, 358769, 358774, 358776, 358785, 358786, 358789,
            358794, 358795, 359195, 359218, 359219, 359221, 359250, 359251,
            359252, 359253, 359259,
        ],
        "road_kinds": "motorway|trunk",
        "min_road_span": 0.006,
        "max_roads": 580,
        "min_park_area": 0.000016,
        "min_water_area": 0.000025,
    },
    "beijing": {
        "has_ocean": False,
        "clip_boundary_to_land": False,
        "keep_box": [39.43, 115.40, 41.07, 117.52],  # All 16 Beijing districts (excludes Xicheng Tianjin enclave)
        "cache_ver": "v2",
        "simplify_admin": 0.0018,
        "simplify_detail": 0.0014,
        "relations": [
            288600,   # 东城区
            568660,   # 西城区
            2988933,  # 朝阳区
            5505984,  # 海淀区
            2988946,  # 丰台区
            5505985,  # 石景山区
            2988902,  # 通州区
            2988895,  # 大兴区
            2988894,  # 昌平区
            2988901,  # 顺义区
            2988898,  # 门头沟区
            2988896,  # 房山区
            2988897,  # 怀柔区
            2988899,  # 密云区
            2988900,  # 平谷区
            2988903,  # 延庆区
        ],
        "road_kinds": "motorway|trunk",
        "min_road_span": 0.01,
        "max_roads": 700,
        "min_park_area": 0.00003,
        "min_water_area": 0.00004,
    },
    "guangzhou": {
        "has_ocean": False,
        "clip_boundary_to_land": False,
        "keep_box": [22.54, 112.94, 23.95, 114.07],  # All 11 Guangzhou districts
        "cache_ver": "v2",
        "simplify_admin": 0.0015,
        "simplify_detail": 0.0012,
        "relations": [
            3987394,  # 越秀区
            3287615,  # 海珠区
            3287617,  # 荔湾区
            3987435,  # 天河区
            3987393,  # 白云区
            3987437,  # 黄埔区
            3287618,  # 番禺区
            3287616,  # 花都区
            3287345,  # 南沙区
            3287298,  # 从化区
            3287299,  # 增城区
        ],
        "road_kinds": "motorway|trunk",
        "min_road_span": 0.009,
        "max_roads": 650,
        "min_park_area": 0.000028,
        "min_water_area": 0.00004,
    },
    "chengdu": {
        "has_ocean": False,
        "clip_boundary_to_land": False,
        "keep_box": [30.08, 102.98, 31.45, 104.91],  # All 20 Chengdu districts/counties/cities
        "cache_ver": "v2",
        "simplify_admin": 0.0018,
        "simplify_detail": 0.0014,
        "relations": [
            4734760,  # 锦江区
            4734707,  # 青羊区
            3579975,  # 金牛区
            4734743,  # 武侯区
            4734807,  # 成华区
            2791742,  # 龙泉驿区
            3581622,  # 青白江区
            3581618,  # 新都区
            3581602,  # 温江区
            2791690,  # 双流区
            3581605,  # 郫都区
            2791692,  # 新津区
            2788721,  # 简阳市
            2110257,  # 都江堰市
            2791685,  # 彭州市
            2791689,  # 邛崃市
            2791680,  # 崇州市
            2791682,  # 金堂县
            2791681,  # 大邑县
            2110259,  # 蒲江县
        ],
        "road_kinds": "motorway|trunk",
        "min_road_span": 0.01,
        "max_roads": 680,
        "min_park_area": 0.00003,
        "min_water_area": 0.00004,
    },
}


def query_overpass(ql, timeout=90, cache_key=None):
    os.makedirs(CACHE_DIR, exist_ok=True)
    if cache_key:
        cp = os.path.join(CACHE_DIR, f"{cache_key}.json")
        if os.path.exists(cp):
            with open(cp, "r", encoding="utf-8") as f:
                return json.load(f)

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
                parsed = json.loads(resp.read().decode("utf-8"))
                if cache_key:
                    cp = os.path.join(CACHE_DIR, f"{cache_key}.json")
                    with open(cp, "w", encoding="utf-8") as f:
                        json.dump(parsed, f, ensure_ascii=False, separators=(",", ":"))
                return parsed
        except Exception as e:
            last_err = e
            print(f"  [warn] attempt {attempt+1} on {url} failed: {e}", file=sys.stderr)
            time.sleep(2 + attempt * 2)
    raise RuntimeError(f"Overpass failed: {last_err}")


def relation_to_polygons(rel_el, keep_geom):
    """Reconstruct valid shapely Polygon/MultiPolygon from an OSM relation with out geom."""
    outer_lines = []
    inner_lines = []
    for m in rel_el.get("members", []):
        if m.get("type") != "way" or not m.get("geometry"):
            continue
        coords = [(p["lon"], p["lat"]) for p in m["geometry"]]
        if len(coords) < 2:
            continue
        role = m.get("role", "outer")
        if role == "inner":
            inner_lines.append(LineString(coords))
        else:
            outer_lines.append(LineString(coords))

    if not outer_lines:
        return None

    outers = list(polygonize(outer_lines))
    if not outers:
        # Fallback: merge and close nearly-closed lines
        merged = linemerge(outer_lines)
        geoms = list(merged.geoms) if isinstance(merged, MultiLineString) else [merged]
        for g in geoms:
            pts = list(g.coords)
            if len(pts) >= 4:
                if pts[0] != pts[-1]:
                    pts.append(pts[0])
                p = make_valid(Polygon(pts))
                if not p.is_empty:
                    outers.append(p)

    if not outers:
        return None

    geom = unary_union([make_valid(p) for p in outers])
    if inner_lines:
        inners = list(polygonize(inner_lines))
        if inners:
            inner_u = unary_union([make_valid(p) for p in inners])
            geom = geom.difference(inner_u)

    geom = make_valid(geom)
    if keep_geom is not None:
        geom = geom.intersection(keep_geom)
    if geom.is_empty:
        return None
    return geom


def iter_polygons(geom):
    if geom is None or geom.is_empty:
        return
    if isinstance(geom, Polygon):
        yield geom
    elif isinstance(geom, MultiPolygon):
        for p in geom.geoms:
            if not p.is_empty:
                yield p
    elif hasattr(geom, "geoms"):
        for g in geom.geoms:
            yield from iter_polygons(g)


def iter_lines(geom):
    if geom is None or geom.is_empty:
        return
    if isinstance(geom, LineString):
        yield geom
    elif isinstance(geom, MultiLineString):
        for g in geom.geoms:
            if not g.is_empty:
                yield g
    elif hasattr(geom, "geoms"):
        for g in geom.geoms:
            yield from iter_lines(g)


def round_ring(coords, precision=5):
    return [[round(c[0], precision), round(c[1], precision)] for c in coords]


def poly_to_features(geom, name, kind, simplify_eps, min_area=0.00001):
    out = []
    for p in iter_polygons(geom):
        if p.area < min_area:
            continue
        sp = p.simplify(simplify_eps, preserve_topology=True)
        for q in iter_polygons(sp):
            if q.area < min_area * 0.5:
                continue
            coords = list(q.exterior.coords)
            if len(coords) >= 4:
                out.append({
                    "name": name,
                    "kind": kind,
                    "closed": True,
                    "coords": round_ring(coords),
                    "_area": q.area,
                })
    return out


def line_to_features(geom, name, kind, simplify_eps, min_len=0.003, color=None):
    out = []
    for ln in iter_lines(geom):
        if ln.length < min_len:
            continue
        sl = ln.simplify(simplify_eps, preserve_topology=False)
        for g in iter_lines(sl):
            coords = list(g.coords)
            if len(coords) >= 2 and g.length >= min_len * 0.8:
                feat = {
                    "name": name,
                    "kind": kind,
                    "closed": False,
                    "coords": round_ring(coords),
                    "_len": g.length,
                }
                if color:
                    feat["color"] = color
                out.append(feat)
    return out


def build_coastal_land_geom(bbox, city_id, cache_prefix=""):
    """
    Fetch OSM natural=coastline ways in padded bbox and reconstruct valid shapely
    land MultiPolygon using OSM's land-on-left orientation.
    """
    s, w, n, e = bbox
    pad = 0.14
    ps, pw, pn, pe = s - pad, w - pad, n + pad, e + pad
    ql = f"""
    [out:json][timeout:65];
    way["natural"="coastline"]({ps:.4f},{pw:.4f},{pn:.4f},{pe:.4f});
    out geom qt;
    """
    res = query_overpass(ql, timeout=85, cache_key=f"{cache_prefix}{city_id}_coastline")
    raw_ways = []
    for el in res.get("elements", []):
        if el.get("type") == "way" and el.get("geometry"):
            pts = [[p["lon"], p["lat"]] for p in el["geometry"]]
            if len(pts) >= 2:
                raw_ways.append(pts)

    # Directed stitching (land is strictly on the LEFT of directed OSM coastline ways)
    remaining = [list(w_) for w_ in raw_ways]
    chains = []
    tol = 0.0008
    while remaining:
        chain = remaining.pop(0)
        changed = True
        while changed:
            changed = False
            if len(chain) >= 4 and math.hypot(chain[0][0] - chain[-1][0], chain[0][1] - chain[-1][1]) < tol:
                break
            c_end, c_start = chain[-1], chain[0]
            best_idx, best_mode, best_d = -1, None, tol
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

    def signed_area(ring):
        a = 0.0
        for i in range(len(ring) - 1):
            a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
        return 0.5 * a

    land_polys = []
    water_holes = []
    open_chains = []
    for ch in chains:
        if len(ch) < 3:
            continue
        if len(ch) >= 4 and math.hypot(ch[0][0] - ch[-1][0], ch[0][1] - ch[-1][1]) < 0.0025:
            ch[-1] = ch[0]
            p = make_valid(Polygon(ch))
            if not p.is_empty:
                if signed_area(ch) > 0:
                    land_polys.append(p)
                else:
                    water_holes.append(p)
        else:
            open_chains.append(ch)

    # Close open mainland chains along the exact fetched bbox perimeter (CCW)
    bs, bw, bn, be = ps, pw, pn, pe
    corners = [(bw, bs), (be, bs), (be, bn), (bw, bn)]

    def project_to_box(pt):
        x, y = pt
        dists = [
            (abs(y - bs), 0, max(0.0, min(1.0, (x - bw) / (be - bw)))),
            (abs(x - be), 1, max(0.0, min(1.0, (y - bs) / (bn - bs)))),
            (abs(y - bn), 2, max(0.0, min(1.0, (be - x) / (be - bw)))),
            (abs(x - bw), 3, max(0.0, min(1.0, (bn - y) / (bn - bs)))),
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

    events = []
    for idx, ch in enumerate(open_chains):
        ts, p_start = project_to_box(ch[0])
        te, p_end = project_to_box(ch[-1])
        ch2 = [p_start] + ch + [p_end]
        events.append({"idx": idx, "ch": ch2, "ts": ts, "te": te})

    def walk_perimeter(t_from, t_to):
        pts = []
        cur = t_from
        target = t_to if t_to >= t_from else t_to + 4.0
        c_idx = int(math.floor(cur)) + 1
        while c_idx < target - 1e-9:
            pts.append(list(corners[c_idx % 4]))
            c_idx += 1
        return pts

    used = set()
    for i, ev in enumerate(events):
        if i in used:
            continue
        ring = []
        cur_idx = i
        guard = 0
        while cur_idx not in used and guard < len(events) + 2:
            guard += 1
            used.add(cur_idx)
            cur_ev = events[cur_idx]
            ring.extend(cur_ev["ch"])
            te = cur_ev["te"]
            best_next = None
            best_dt = 5.0
            for j, cand in enumerate(events):
                dt = (cand["ts"] - te) % 4.0
                if dt < 1e-9:
                    dt = 4.0
                if dt < best_dt:
                    best_dt = dt
                    best_next = j
            if best_next is None:
                break
            ring.extend(walk_perimeter(te, events[best_next]["ts"]))
            if best_next == i:
                break
            cur_idx = best_next
        if len(ring) >= 4:
            ring.append(ring[0])
            p = make_valid(Polygon(ring))
            if not p.is_empty:
                land_polys.append(p)

    if not land_polys:
        return None
    land = unary_union(land_polys)
    if water_holes:
        land = land.difference(unary_union(water_holes))
    return make_valid(land)


def load_landmarks_from_ts():
    """Parse city landmark coordinates from src/data/cities.ts to verify 100% containment."""
    text = open(os.path.join(ROOT_DIR, "src", "data", "cities.ts"), "r", encoding="utf-8").read()
    parts = re.split(r"\n  ['\"]?([a-z-]+)['\"]?: \{\n    id:", text)
    out = {}
    for i in range(1, len(parts), 2):
        cid = parts[i]
        blk = parts[i + 1]
        lm_start = blk.find("landmarks:")
        lm_blk = blk[lm_start:] if lm_start != -1 else blk
        pairs = re.findall(r"id:\s*'([^']+)'[\s\S]*?lat:\s*([\d.-]+),\s*lng:\s*([\d.-]+)", lm_blk)
        out[cid] = [(lid, float(lat), float(lng)) for lid, lat, lng in pairs]
    return out


def fetch_admin_boundaries(city_id, spec):
    cp = f"{spec.get('cache_ver')}_" if spec.get("cache_ver") else ""
    rel_ids = ",".join(str(r) for r in spec["relations"])
    ql = f"""
    [out:json][timeout:85];
    relation(id:{rel_ids});
    out geom qt;
    """
    res = query_overpass(ql, timeout=105, cache_key=f"{cp}{city_id}_admin_rels")
    s, w, n, e = spec["keep_box"]
    keep_geom = box(w, s, e, n)

    districts = []
    for el in res.get("elements", []):
        if el.get("type") != "relation":
            continue
        tags = el.get("tags", {})
        name = tags.get("name:en") or tags.get("name") or str(el["id"])
        geom = relation_to_polygons(el, keep_geom)
        if geom is None or geom.is_empty:
            print(f"  [warn] Empty relation {el['id']} ({name})", file=sys.stderr)
            continue
        # Drop tiny remote exclaves (< 0.5% of district area and far from largest part)
        polys = list(iter_polygons(geom))
        if len(polys) > 1:
            max_a = max(p.area for p in polys)
            polys = [p for p in polys if p.area >= min(0.00004, max_a * 0.002)]
            geom = unary_union(polys) if polys else geom
        districts.append((name, geom))

    if not districts:
        raise RuntimeError(f"No valid administrative polygons built for {city_id}")

    raw_union = make_valid(unary_union([g for _, g in districts]).buffer(0.0001).buffer(-0.0001))
    minx, miny, maxx, maxy = raw_union.bounds

    land_geom = None
    if spec["has_ocean"] or spec["clip_boundary_to_land"]:
        print(f"  Fetching coastline land polygons for {city_id}...")
        land_geom = build_coastal_land_geom([miny, minx, maxy, maxx], city_id, cache_prefix=cp)

    if spec["clip_boundary_to_land"] and land_geom is not None:
        # Intersect administrative boundaries with real coastline land polygons (e.g., Shanghai & Shenzhen)
        clipped_districts = []
        for name, dg in districts:
            ig = make_valid(dg.intersection(land_geom))
            if not ig.is_empty:
                clipped_districts.append((name, ig))
        districts = clipped_districts
        city_boundary = make_valid(raw_union.intersection(land_geom))
        # Drop tiny islets < 0.00003 deg^2 (~0.3 km^2)
        kept = [p for p in iter_polygons(city_boundary) if p.area >= 0.00003]
        city_boundary = make_valid(unary_union(kept)) if kept else city_boundary
    else:
        city_boundary = raw_union

    # For coastal ocean-fill cities (HK, Tokyo, Osaka), clip landPolygons & district dividers strictly
    city_land_geom = None
    if spec["has_ocean"] and land_geom is not None:
        city_land_geom = make_valid(land_geom.intersection(city_boundary))

    return city_boundary, districts, city_land_geom


def fetch_detail_layers(city_id, spec, city_boundary, city_land_geom):
    cp = f"{spec.get('cache_ver')}_" if spec.get("cache_ver") else ""
    minx, miny, maxx, maxy = city_boundary.bounds
    bbox_str = f"{miny:.4f},{minx:.4f},{maxy:.4f},{maxx:.4f}"
    eps = spec["simplify_detail"]

    # 1. Coastlines + Rivers + Wide Water Bodies (ways & relations)
    print(f"  [1/4] Fetching water & coastlines ({bbox_str})...")
    q_water = f"""
    [out:json][timeout:85];
    (
      way["natural"="coastline"]({bbox_str});
      way["waterway"="river"]["name"]({bbox_str});
      way["natural"="water"]["water"~"^(river|lake|reservoir|lagoon|canal)$"]["name"]({bbox_str});
      way["natural"="water"]["name"]({bbox_str});
      relation["natural"="water"]["water"~"^(river|lake|reservoir)$"]["name"]({bbox_str});
    );
    out geom qt;
    """
    res_w = query_overpass(q_water, timeout=105, cache_key=f"{cp}{city_id}_water_full")

    coastlines_feats = []
    river_feats = []
    water_polys = []

    for el in res_w.get("elements", []):
        tags = el.get("tags", {})
        name = tags.get("name:en") or tags.get("name") or ""
        if el.get("type") == "way" and el.get("geometry"):
            pts = [(p["lon"], p["lat"]) for p in el["geometry"]]
            if len(pts) < 2:
                continue
            if tags.get("natural") == "coastline":
                ln = LineString(pts).intersection(city_boundary.buffer(0.002))
                coastlines_feats.extend(line_to_features(ln, name, "coastline", eps * 0.85, min_len=0.0025))
            elif tags.get("waterway") == "river":
                ln = LineString(pts).intersection(city_boundary)
                river_feats.extend(line_to_features(ln, name, "river", eps, min_len=0.004))
            elif tags.get("natural") == "water" and len(pts) >= 4 and pts[0] == pts[-1]:
                poly = make_valid(Polygon(pts)).intersection(city_boundary)
                if not poly.is_empty:
                    water_polys.append((name, poly))
        elif el.get("type") == "relation" and tags.get("natural") == "water":
            poly = relation_to_polygons(el, city_boundary)
            if poly is not None and not poly.is_empty:
                water_polys.append((name, poly))

    water_body_feats = []
    for name, pg in water_polys:
        water_body_feats.extend(poly_to_features(pg, name, "water", eps * 1.05, min_area=spec["min_water_area"]))

    water_body_feats.sort(key=lambda f: f["_area"], reverse=True)
    water_body_feats = water_body_feats[:220]
    river_feats.sort(key=lambda f: f["_len"], reverse=True)
    river_feats = river_feats[:340]
    coastlines_feats.sort(key=lambda f: f["_len"], reverse=True)
    coastlines_feats = coastlines_feats[:420]

    # 2. Roads (motorway + trunk + optional primary)
    print(f"  [2/4] Fetching roads ({spec['road_kinds']})...")
    q_roads = f"""
    [out:json][timeout:75];
    way["highway"~"^({spec['road_kinds']})$"]["name"]({bbox_str});
    out geom qt;
    """
    res_r = query_overpass(q_roads, timeout=105, cache_key=f"{cp}{city_id}_roads_full")
    # Merge contiguous road segments by (kind, name) so highways render continuously and compactly
    roads_by_key = {}
    for el in res_r.get("elements", []):
        if el.get("type") != "way" or not el.get("geometry"):
            continue
        pts = [(p["lon"], p["lat"]) for p in el["geometry"]]
        if len(pts) < 2:
            continue
        tags = el.get("tags", {})
        kind = tags.get("highway", "primary")
        name = tags.get("name:en") or tags.get("name") or ""
        roads_by_key.setdefault((kind, name), []).append(LineString(pts))

    road_feats = []
    for (kind, name), lns in roads_by_key.items():
        merged = linemerge(lns)
        clipped = merged.intersection(city_boundary)
        road_feats.extend(line_to_features(clipped, name, kind, eps * 1.1, min_len=spec["min_road_span"]))

    # Prioritize motorways, then trunks, then primary by length
    kind_rank = {"motorway": 3, "trunk": 2, "primary": 1}
    road_feats.sort(key=lambda f: (kind_rank.get(f["kind"], 0), f["_len"]), reverse=True)
    road_feats = road_feats[:spec["max_roads"]]

    # 3. Parks & Landcover (forest, commercial, campus, industrial)
    print(f"  [3/4] Fetching parks & landcover...")
    q_lc = f"""
    [out:json][timeout:85];
    (
      way["leisure"="park"]["name"]({bbox_str});
      way["landuse"~"^(forest|commercial|retail|industrial)$"]["name"]({bbox_str});
      way["natural"="wood"]["name"]({bbox_str});
      way["amenity"="university"]["name"]({bbox_str});
      way["aeroway"="aerodrome"]["name"]({bbox_str});
    );
    out geom qt;
    """
    res_lc = query_overpass(q_lc, timeout=105, cache_key=f"{cp}{city_id}_landcover_full")
    park_feats = []
    lc_buckets = {"forest": [], "commercial": [], "campus": [], "industrial": []}
    lc_clip = city_land_geom if city_land_geom is not None else city_boundary

    for el in res_lc.get("elements", []):
        if el.get("type") != "way" or not el.get("geometry"):
            continue
        pts = [(p["lon"], p["lat"]) for p in el["geometry"]]
        if len(pts) < 4 or pts[0] != pts[-1]:
            continue
        tags = el.get("tags", {})
        name = tags.get("name:en") or tags.get("name") or ""
        poly = make_valid(Polygon(pts))
        if poly.area < spec["min_park_area"] * 0.7:
            continue
        poly = poly.intersection(lc_clip)
        if poly.is_empty:
            continue
        if tags.get("leisure") == "park":
            park_feats.extend(poly_to_features(poly, name, "park", eps * 1.15, min_area=spec["min_park_area"]))
        else:
            lu = tags.get("landuse", "")
            nat = tags.get("natural", "")
            am = tags.get("amenity", "")
            aero = tags.get("aeroway", "")
            if lu == "forest" or nat == "wood":
                k = "forest"
            elif lu in ("commercial", "retail"):
                k = "commercial"
            elif am == "university":
                k = "campus"
            elif lu == "industrial" or aero == "aerodrome":
                k = "industrial"
            else:
                continue
            lc_buckets[k].extend(poly_to_features(poly, name, k, eps * 1.25, min_area=spec["min_park_area"]))

    park_feats.sort(key=lambda f: f["_area"], reverse=True)
    park_feats = park_feats[:220]
    landcover_feats = []
    lc_caps = {"forest": 130, "commercial": 95, "campus": 65, "industrial": 90}
    for k, cap in lc_caps.items():
        b = lc_buckets[k]
        b.sort(key=lambda f: f["_area"], reverse=True)
        landcover_feats.extend(b[:cap])

    # 4. Continuous Colored Metro / Subway Route Relations
    print(f"  [4/4] Fetching subway route relations...")
    q_metro = f"""
    [out:json][timeout:85];
    (
      relation["route"~"^(subway|metro|light_rail|monorail)$"]({bbox_str});
    );
    out geom qt;
    """
    res_m = query_overpass(q_metro, timeout=115, cache_key=f"{cp}{city_id}_metro_full")
    metro_groups = {}
    for el in res_m.get("elements", []):
        if el.get("type") != "relation":
            continue
        tags = el.get("tags", {})
        name = tags.get("name:en") or tags.get("name") or tags.get("ref") or ""
        color = tags.get("colour") or tags.get("color") or ""
        if color and not re.match(r"^#[0-9a-fA-F]{3,6}$", color):
            color = ""
        # Group by (name or ref) to collapse bidirectional route variants cleanly
        base_name = re.sub(r"\s*[\(\[（].*?[\)\]）]", "", name).strip() or name
        key = (base_name, color)
        for m in el.get("members", []):
            if m.get("type") != "way" or not m.get("geometry"):
                continue
            role = m.get("role", "")
            if role in ("platform", "stop", "station", "platform_entry_only", "platform_exit_only"):
                continue
            pts = [(p["lon"], p["lat"]) for p in m["geometry"]]
            if len(pts) >= 2:
                metro_groups.setdefault(key, []).append(LineString(pts))

    rail_feats = []
    for (name, color), lns in metro_groups.items():
        # Deduplicate overlapping outbound/inbound parallel tracks by union + linemerge
        merged = linemerge(lns)
        clipped = merged.intersection(city_boundary)
        rail_feats.extend(line_to_features(clipped, name, "subway", eps * 0.9, min_len=0.005, color=color or None))

    # Deduplicate near-identical bidirectional subway tracks (same name & close endpoints)
    rail_feats.sort(key=lambda f: f["_len"], reverse=True)
    dedup_rail = []
    for rf in rail_feats:
        p0, p1 = rf["coords"][0], rf["coords"][-1]
        mid = rf["coords"][len(rf["coords"]) // 2]
        dup = False
        for kept in dedup_rail:
            if kept["name"] != rf["name"]:
                continue
            q0, q1 = kept["coords"][0], kept["coords"][-1]
            qmid = kept["coords"][len(kept["coords"]) // 2]
            d_same = math.hypot(p0[0] - q0[0], p0[1] - q0[1]) + math.hypot(p1[0] - q1[0], p1[1] - q1[1])
            d_rev = math.hypot(p0[0] - q1[0], p0[1] - q1[1]) + math.hypot(p1[0] - q0[0], p1[1] - q0[1])
            d_mid = math.hypot(mid[0] - qmid[0], mid[1] - qmid[1])
            if min(d_same, d_rev) < 0.012 and d_mid < 0.008:
                dup = True
                break
        if not dup:
            dedup_rail.append(rf)
    rail_feats = dedup_rail[:220]

    # Strip temporary sorting keys
    for lst in (coastlines_feats, river_feats, water_body_feats, road_feats, park_feats, landcover_feats, rail_feats):
        for f in lst:
            f.pop("_area", None)
            f.pop("_len", None)

    return {
        "coastlines": coastlines_feats,
        "rivers": river_feats,
        "waterBodies": water_body_feats,
        "roads": road_feats,
        "parks": park_feats,
        "landcover": landcover_feats,
        "railways": rail_feats,
    }


def build_city(city_id, all_landmarks):
    spec = CITY_SPECS[city_id]
    print(f"\n================ {city_id} ================")
    city_boundary, districts, city_land_geom = fetch_admin_boundaries(city_id, spec)

    minx, miny, maxx, maxy = city_boundary.bounds
    bbox = [round(miny, 4), round(minx, 4), round(maxy, 4), round(maxx, 4)]
    print(f"  Admin boundary bbox={bbox}, districts={len(districts)}, boundary_polys={len(list(iter_polygons(city_boundary)))}")

    # Verify landmark containment!
    lms = all_landmarks.get(city_id, [])
    outside = []
    for lid, lat, lng in lms:
        pt = Point(lng, lat)
        if not city_boundary.buffer(0.003).contains(pt):
            outside.append((lid, lat, lng))
    if outside:
        print(f"  [WARN] Landmarks outside boundary for {city_id}: {outside}", file=sys.stderr)
    else:
        print(f"  [OK] All {len(lms)} landmarks are inside the closed administrative boundary!")

    # Export closed outer silhouette polygons
    boundary_feats = poly_to_features(city_boundary, city_id, "boundary", spec["simplify_admin"], min_area=0.00003)
    for f in boundary_feats:
        f.pop("_area", None)

    # Export closed individual districts (for ocean cities like HK/Tokyo/Osaka, clip district dividers to land so harbours stay clean!)
    district_feats = []
    for dname, dgeom in districts:
        target_g = dgeom
        if spec["has_ocean"] and city_land_geom is not None:
            clipped = make_valid(dgeom.intersection(city_land_geom))
            if not clipped.is_empty:
                target_g = clipped
        feats = poly_to_features(target_g, dname, "district", spec["simplify_admin"], min_area=0.00003)
        for f in feats:
            f.pop("_area", None)
        district_feats.extend(feats)

    # Export clipped landPolygons for ocean cities
    land_poly_feats = []
    if spec["has_ocean"] and city_land_geom is not None:
        land_poly_feats = poly_to_features(city_land_geom, city_id, "land", spec["simplify_admin"] * 0.85, min_area=0.00002)
        for f in land_poly_feats:
            f.pop("_area", None)

    detail = fetch_detail_layers(city_id, spec, city_boundary, city_land_geom)

    # If metro fetch returned sparse lines (e.g. Tokyo JR + Metro), preserve existing rich railways if ours < 25
    existing_path = os.path.join(MAPS_DIR, f"{city_id}.json")
    if len(detail["railways"]) < 15 and os.path.exists(existing_path):
        old = json.load(open(existing_path, "r", encoding="utf-8"))
        print(f"  [info] Keeping existing {len(old['layers'].get('railways', []))} railways (fetched {len(detail['railways'])})")
        detail["railways"] = old["layers"].get("railways", [])

    payload = {
        "cityId": city_id,
        "bbox": bbox,
        "hasOcean": spec["has_ocean"],
        "attribution": "© OpenStreetMap contributors",
        "license": "ODbL 1.0 (https://opendatacommons.org/licenses/odbl/)",
        "source": "OpenStreetMap via Overpass API",
        "fetchedAt": datetime.now(timezone.utc).isoformat(),
        "layers": {
            "boundary": boundary_feats,
            "landPolygons": land_poly_feats,
            "landcover": detail["landcover"],
            "coastlines": detail["coastlines"],
            "rivers": detail["rivers"],
            "waterBodies": detail["waterBodies"],
            "roads": detail["roads"],
            "railways": detail["railways"],
            "parks": detail["parks"],
            "districts": district_feats,
        },
    }

    os.makedirs(MAPS_DIR, exist_ok=True)
    with open(existing_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    size_kb = os.path.getsize(existing_path) / 1024
    print(
        f"  -> Wrote {existing_path} ({size_kb:.1f} KB) | "
        f"boundary={len(boundary_feats)} districts={len(district_feats)} land={len(land_poly_feats)} "
        f"water={len(detail['waterBodies'])} rivers={len(detail['rivers'])} roads={len(detail['roads'])} "
        f"rail={len(detail['railways'])} parks={len(detail['parks'])} landcover={len(detail['landcover'])}"
    )


def main():
    all_landmarks = load_landmarks_from_ts()
    targets = sys.argv[1:] if len(sys.argv) > 1 else list(CITY_SPECS.keys())
    for cid in targets:
        if cid not in CITY_SPECS:
            print(f"Unknown city: {cid}", file=sys.stderr)
            sys.exit(1)
        build_city(cid, all_landmarks)
        time.sleep(1.5)


if __name__ == "__main__":
    main()
