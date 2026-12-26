"""Group cognitive map aggregation (raw median distances + aligned-individual positions).

Exact Python counterpart to src/core/group/index.ts.
"""

from __future__ import annotations

import math
from typing import Any

from .projection import project_city_landmarks
from .reconstruction import pair_key, reconstruct_mental_map


def _median(values: list[float]) -> float:
    s = sorted(values)
    mid = len(s) // 2
    return s[mid] if len(s) % 2 == 1 else (s[mid - 1] + s[mid]) / 2.0


def aggregate_group_sessions(
    city: dict[str, Any],
    sessions: list[dict[str, Any]],
    cohort_label: str,
    solver_mode: str = "topology-basin",
) -> dict[str, Any]:
    _, by_id = project_city_landmarks(city)
    pair_distances: dict[str, dict[str, Any]] = {}
    total_answered_edges = 0

    for session in sessions:
        for obs in session["observations"]:
            km = obs.get("estimatedKm")
            if obs.get("status") == "answered" and km is not None and math.isfinite(float(km)) and float(km) > 0.0:
                total_answered_edges += 1
                la, lb = obs["landmarkA"], obs["landmarkB"]
                key = pair_key(la, lb)
                a, b = (la, lb) if la < lb else (lb, la)
                if key not in pair_distances:
                    pair_distances[key] = {"a": a, "b": b, "values": []}
                pair_distances[key]["values"].append(float(km))

    # Method 1: Raw median pairwise distance aggregation -> MDS
    raw_distance_map = None
    if len(pair_distances) >= 3:
        agg_obs: list[dict[str, Any]] = []
        for order, (key, entry) in enumerate(pair_distances.items(), start=1):
            agg_obs.append(
                {
                    "id": f"agg-{key}",
                    "landmarkA": entry["a"],
                    "landmarkB": entry["b"],
                    "estimatedKm": _median(entry["values"]),
                    "status": "answered",
                    "confidence": 2,
                    "responseTimeMs": 0,
                    "questionOrder": order,
                    "timestamp": 0,
                }
            )
        raw_distance_map = reconstruct_mental_map(
            city,
            agg_obs,
            restarts=12,
            max_iterations=350,
            solver_mode=solver_mode,
        )

    # Method 2: Individual reconstruction + rigid Procrustes alignment -> per-landmark mean & dispersion
    samples_by_lm: dict[str, list[tuple[float, float]]] = {lm["id"]: [] for lm in city["landmarks"]}
    individual_scales: list[float] = []
    aligned_individual_count = 0

    for session in sessions:
        answered = [
            {
                "id": f"{session['sessionId']}-{idx}",
                "landmarkA": o["landmarkA"],
                "landmarkB": o["landmarkB"],
                "estimatedKm": float(o["estimatedKm"]),
                "status": "answered",
                "confidence": int(o.get("confidence", 2)),
                "responseTimeMs": int(o.get("responseTimeMs", 0)),
                "questionOrder": int(o.get("questionOrder", idx + 1)),
                "timestamp": 0,
            }
            for idx, o in enumerate(session["observations"])
            if o.get("status") == "answered"
            and o.get("estimatedKm") is not None
            and float(o["estimatedKm"]) > 0.0
        ]
        if len(answered) < 4:
            continue

        rec = reconstruct_mental_map(
            city,
            answered,
            restarts=8,
            max_iterations=260,
            solver_mode=solver_mode,
        )
        aligned_individual_count += 1
        individual_scales.append(float(rec["overallScaleFactor"]))
        for lm in rec["landmarks"]:
            if lm["constraintLevel"] != "unobserved":
                mp = lm["mentalPos"]
                samples_by_lm[lm["id"]].append((float(mp["x"]), float(mp["y"])))

    aligned_stats: list[dict[str, Any]] = []
    for lm in city["landmarks"]:
        lid = lm["id"]
        tx, ty = by_id[lid]
        pts = samples_by_lm[lid]
        if not pts:
            aligned_stats.append(
                {
                    "id": lid,
                    "truePos": {"x": tx, "y": ty},
                    "meanPos": {"x": tx, "y": ty},
                    "stdX": 0.0,
                    "stdY": 0.0,
                    "sampleCount": 0,
                    "uncertaintyKm": None,
                }
            )
            continue

        mx = sum(p[0] for p in pts) / len(pts)
        my = sum(p[1] for p in pts) / len(pts)
        if len(pts) > 1:
            vx = sum((p[0] - mx) ** 2 for p in pts) / (len(pts) - 1)
            vy = sum((p[1] - my) ** 2 for p in pts) / (len(pts) - 1)
        else:
            vx, vy = 0.0, 0.0
        std_x, std_y = math.sqrt(vx), math.sqrt(vy)
        aligned_stats.append(
            {
                "id": lid,
                "truePos": {"x": tx, "y": ty},
                "meanPos": {"x": mx, "y": my},
                "stdX": std_x,
                "stdY": std_y,
                "sampleCount": len(pts),
                "uncertaintyKm": math.hypot(std_x, std_y),
            }
        )

    mean_ind_scale: float | None = None
    scale_std: float | None = None
    if individual_scales:
        mean_ind_scale = sum(individual_scales) / len(individual_scales)
        if len(individual_scales) > 1:
            var = sum((s - mean_ind_scale) ** 2 for s in individual_scales) / (len(individual_scales) - 1)
            scale_std = math.sqrt(var)
        else:
            scale_std = 0.0

    return {
        "cityId": city["id"],
        "cohortLabel": cohort_label,
        "sessionCount": len(sessions),
        "totalAnsweredEdges": total_answered_edges,
        "isStatisticallySmall": len(sessions) < 15,
        "rawDistanceMap": raw_distance_map,
        "alignedIndividualStats": aligned_stats,
        "alignedIndividualCount": aligned_individual_count,
        "meanIndividualScale": mean_ind_scale,
        "scaleStdDev": scale_std,
    }
