"""Weighted incomplete Metric MDS (SMACOF + Armijo polish) & graph connectivity analysis.

Exact Python/NumPy counterpart to src/core/reconstruction/index.ts & src/core/matrix/index.ts.
"""

from __future__ import annotations

import math
from collections import deque
from dataclasses import dataclass
from typing import Any

import numpy as np

from .procrustes import align_procrustes_rigid
from .projection import project_city_landmarks


def pair_key(a: str, b: str) -> str:
    return f"{a}::{b}" if a < b else f"{b}::{a}"


def _median(values: list[float]) -> float:
    if not values:
        return 0.0
    s = sorted(values)
    mid = len(s) // 2
    return s[mid] if len(s) % 2 == 1 else (s[mid - 1] + s[mid]) / 2.0


def _is_cross_barrier(city: dict[str, Any], id_a: str, id_b: str, lm_by_id: dict[str, dict[str, Any]]) -> bool:
    lm_a = lm_by_id.get(id_a)
    lm_b = lm_by_id.get(id_b)
    if not lm_a or not lm_b:
        return False
    side_a = set(city["barrier"]["sideA"])
    side_b = set(city["barrier"]["sideB"])
    in_a1, in_b1 = lm_a["barrierSide"] in side_a, lm_a["barrierSide"] in side_b
    in_a2, in_b2 = lm_b["barrierSide"] in side_a, lm_b["barrierSide"] in side_b
    return (in_a1 and in_b2) or (in_b1 and in_a2)


def _classify_zone_pair(id_a: str, id_b: str, lm_by_id: dict[str, dict[str, Any]]) -> str:
    lm_a = lm_by_id.get(id_a)
    lm_b = lm_by_id.get(id_b)
    if not lm_a or not lm_b:
        return "mixed"
    if lm_a["zone"] == "core" and lm_b["zone"] == "core":
        return "core"
    if lm_a["zone"] == "outer" and lm_b["zone"] == "outer":
        return "periphery"
    return "mixed"


@dataclass
class _Edge:
    i: int
    j: int
    id_a: str
    id_b: str
    estimated_km: float
    true_km: float
    weight: float
    confidence: int


def analyze_connectivity(landmark_ids: list[str], edges: list[_Edge]) -> dict[str, Any]:
    n = len(landmark_ids)
    adj: dict[str, set[str]] = {lid: set() for lid in landmark_ids}
    for e in edges:
        adj[e.id_a].add(e.id_b)
        adj[e.id_b].add(e.id_a)

    observed_ids = [lid for lid in landmark_ids if len(adj[lid]) > 0]
    isolated_ids = [lid for lid in landmark_ids if len(adj[lid]) == 0]

    # Connected components
    visited: set[str] = set()
    components: list[list[str]] = []
    for lid in observed_ids:
        if lid in visited:
            continue
        comp: list[str] = []
        q = deque([lid])
        visited.add(lid)
        while q:
            curr = q.popleft()
            comp.append(curr)
            for nxt in sorted(adj[curr]):
                if nxt not in visited:
                    visited.add(nxt)
                    q.append(nxt)
        components.append(comp)
    components.sort(key=len, reverse=True)

    # Tarjan's bridge-finding algorithm
    disc: dict[str, int] = {}
    low: dict[str, int] = {}
    bridges: list[list[str]] = []
    timer = [0]

    def dfs(u: str, parent: str | None) -> None:
        timer[0] += 1
        disc[u] = timer[0]
        low[u] = timer[0]
        for v in sorted(adj[u]):
            if v == parent:
                continue
            if v not in disc:
                dfs(v, u)
                low[u] = min(low[u], low[v])
                if low[v] > disc[u]:
                    bridges.append([u, v])
            else:
                low[u] = min(low[u], disc[v])

    for lid in observed_ids:
        if lid not in disc:
            dfs(lid, None)

    under_constrained = [lid for lid in observed_ids if len(adj[lid]) < 2]
    weakly_constrained = [lid for lid in observed_ids if len(adj[lid]) == 2]

    obs_count = len(observed_ids)
    possible_edges = (n * (n - 1)) // 2
    avg_degree = (2.0 * len(edges)) / obs_count if obs_count > 0 else 0.0
    is_connected = len(components) <= 1 and obs_count > 0
    is_sufficient = (
        obs_count >= 3
        and is_connected
        and len(edges) >= 2 * obs_count - 3
        and len(under_constrained) == 0
        and len(bridges) == 0
    )

    return {
        "totalLandmarks": n,
        "observedLandmarks": obs_count,
        "observedEdges": len(edges),
        "possibleEdges": possible_edges,
        "density": len(edges) / possible_edges if possible_edges > 0 else 0.0,
        "components": components,
        "isConnected": is_connected,
        "isolatedIds": isolated_ids,
        "underConstrainedIds": under_constrained,
        "weaklyConstrainedIds": weakly_constrained,
        "bridges": bridges,
        "averageDegree": avg_degree,
        "isGeometricallySufficient": is_sufficient,
    }


def _compute_raw_stress(coords: np.ndarray, u_idx: np.ndarray, v_idx: np.ndarray, d_vec: np.ndarray, w_vec: np.ndarray) -> float:
    diff = coords[u_idx] - coords[v_idx]
    dists = np.hypot(diff[:, 0], diff[:, 1])
    res = dists - d_vec
    return float(np.sum(w_vec * res * res))


def _classical_mds_init(
    n: int,
    u_idx: np.ndarray,
    v_idx: np.ndarray,
    d_vec: np.ndarray,
    rng: np.random.Generator,
) -> np.ndarray:
    inf = 1e9
    dist_mat = np.full((n, n), inf, dtype=np.float64)
    np.fill_diagonal(dist_mat, 0.0)
    for u, v, d in zip(u_idx, v_idx, d_vec):
        if d < dist_mat[u, v]:
            dist_mat[u, v] = d
            dist_mat[v, u] = d
    mean_d = float(np.mean(d_vec)) if len(d_vec) > 0 else 5.0

    # Floyd-Warshall
    for k in range(n):
        cand = dist_mat[:, k : k + 1] + dist_mat[k : k + 1, :]
        dist_mat = np.minimum(dist_mat, cand)

    finite = dist_mat[dist_mat < inf]
    max_finite = float(np.max(finite)) if finite.size > 0 else mean_d
    dist_mat[dist_mat >= inf] = max_finite * 1.4

    d2 = dist_mat * dist_mat
    row_mean = d2.mean(axis=1, keepdims=True)
    col_mean = d2.mean(axis=0, keepdims=True)
    grand_mean = float(d2.mean())
    b_mat = -0.5 * (d2 - row_mean - col_mean + grand_mean)

    try:
        vals, vecs = np.linalg.eigh(b_mat)
        order = np.argsort(vals)[::-1]
        l1 = max(0.0, float(vals[order[0]])) if n >= 1 else 0.0
        l2 = max(0.0, float(vals[order[1]])) if n >= 2 else 0.0
        x = math.sqrt(l1) * vecs[:, order[0]] + rng.normal(0.0, 1e-3, size=n)
        y = (math.sqrt(l2) * vecs[:, order[1]] if n >= 2 else np.zeros(n)) + rng.normal(0.0, 1e-3, size=n)
        return np.column_stack([x, y])
    except Exception:
        s = max(1.0, mean_d * 0.6)
        return rng.normal(0.0, s, size=(n, 2))


def _solve_smacof_run(
    n: int,
    u_idx: np.ndarray,
    v_idx: np.ndarray,
    d_vec: np.ndarray,
    w_vec: np.ndarray,
    v_pinv: np.ndarray,
    init: np.ndarray,
    max_iterations: int,
    tolerance: float,
) -> tuple[np.ndarray, float, int, bool]:
    coords = init.copy()
    prev_stress = _compute_raw_stress(coords, u_idx, v_idx, d_vec, w_vec)
    converged = False
    it = 0

    for it in range(1, max_iterations + 1):
        diff = coords[u_idx] - coords[v_idx]
        dists = np.hypot(diff[:, 0], diff[:, 1])
        mask = dists > 1e-10
        factors = np.zeros_like(dists)
        factors[mask] = (w_vec[mask] * d_vec[mask]) / dists[mask]

        contrib = diff * factors[:, None]
        bz = np.zeros((n, 2), dtype=np.float64)
        np.add.at(bz, u_idx, contrib)
        np.add.at(bz, v_idx, -contrib)

        coords = v_pinv @ bz
        stress = _compute_raw_stress(coords, u_idx, v_idx, d_vec, w_vec)
        rel = (prev_stress - stress) / max(prev_stress, 1e-12)
        prev_stress = stress
        if abs(rel) < tolerance and it >= 10:
            converged = True
            break

    # Light Armijo gradient polish
    for _ in range(30):
        diff = coords[u_idx] - coords[v_idx]
        dists = np.hypot(diff[:, 0], diff[:, 1])
        mask = dists > 1e-10
        coeffs = np.zeros_like(dists)
        coeffs[mask] = (2.0 * w_vec[mask] * (dists[mask] - d_vec[mask])) / dists[mask]

        grad = np.zeros((n, 2), dtype=np.float64)
        g_edge = diff * coeffs[:, None]
        np.add.at(grad, u_idx, g_edge)
        np.add.at(grad, v_idx, -g_edge)

        g_norm_sq = float(np.sum(grad * grad))
        if g_norm_sq < 1e-12:
            converged = True
            break

        alpha = 0.05
        accepted = False
        for _ls in range(12):
            cand = coords - alpha * grad
            cand_stress = _compute_raw_stress(cand, u_idx, v_idx, d_vec, w_vec)
            if cand_stress < prev_stress - 1e-4 * alpha * g_norm_sq:
                rel = (prev_stress - cand_stress) / max(prev_stress, 1e-12)
                coords = cand
                prev_stress = cand_stress
                accepted = True
                if rel < tolerance * 0.1:
                    converged = True
                break
            alpha *= 0.5
        if not accepted:
            break

    return coords, prev_stress, it, converged


def _solve_weak_prior_run(
    n: int,
    u_idx: np.ndarray,
    v_idx: np.ndarray,
    d_vec: np.ndarray,
    w_vec: np.ndarray,
    init: np.ndarray,
    prior_targets: np.ndarray,
    alpha: float,
    max_iterations: int,
    tolerance: float,
) -> tuple[np.ndarray, float, int, bool]:
    coords = init.copy()

    def total_obj(pts: np.ndarray) -> tuple[float, float]:
        s = _compute_raw_stress(pts, u_idx, v_idx, d_vec, w_vec)
        d_p = pts - prior_targets
        reg = float(np.sum(d_p * d_p))
        return s + alpha * reg, s

    cur_total, cur_stress = total_obj(coords)
    converged = False
    it = 0

    for it in range(1, max_iterations * 2 + 1):
        diff = coords[u_idx] - coords[v_idx]
        dists = np.hypot(diff[:, 0], diff[:, 1])
        mask = dists > 1e-10
        coeffs = np.zeros_like(dists)
        coeffs[mask] = (2.0 * w_vec[mask] * (dists[mask] - d_vec[mask])) / dists[mask]

        grad = 2.0 * alpha * (coords - prior_targets)
        g_edge = diff * coeffs[:, None]
        np.add.at(grad, u_idx, g_edge)
        np.add.at(grad, v_idx, -g_edge)

        g_norm_sq = float(np.sum(grad * grad))
        if g_norm_sq < 1e-10:
            converged = True
            break

        step = 0.04
        accepted = False
        for _ls in range(12):
            cand = coords - step * grad
            nt, ns = total_obj(cand)
            if nt < cur_total - 1e-4 * step * g_norm_sq:
                rel = (cur_total - nt) / max(cur_total, 1e-12)
                coords = cand
                cur_total, cur_stress = nt, ns
                accepted = True
                if rel < tolerance and it >= 20:
                    converged = True
                break
            step *= 0.5
        if not accepted or converged:
            break

    return coords, cur_stress, it, converged


def reconstruct_mental_map(
    city: dict[str, Any],
    observations: list[dict[str, Any]],
    *,
    restarts: int = 16,
    max_iterations: int = 450,
    tolerance: float = 1e-7,
    weight_by_confidence: bool = False,
    seed: int = 20260417,
    solver_mode: str = "topology-basin",
    prior_alpha: float = 0.015,
) -> dict[str, Any]:
    """Reconstruct 2D mental coordinates from sparse, possibly non-metric distance estimates."""
    _, by_id = project_city_landmarks(city)
    lm_by_id = {lm["id"]: lm for lm in city["landmarks"]}
    landmark_ids = [lm["id"] for lm in city["landmarks"]]
    index_by_id = {lid: i for i, lid in enumerate(landmark_ids)}

    latest_by_pair: dict[str, dict[str, Any]] = {}
    for obs in observations:
        if (
            obs.get("status") == "answered"
            and obs.get("estimatedKm") is not None
            and math.isfinite(float(obs["estimatedKm"]))
            and float(obs["estimatedKm"]) > 0.0
        ):
            la, lb = obs["landmarkA"], obs["landmarkB"]
            if la in index_by_id and lb in index_by_id and la != lb:
                latest_by_pair[pair_key(la, lb)] = obs

    edges: list[_Edge] = []
    for obs in latest_by_pair.values():
        i_raw, j_raw = index_by_id[obs["landmarkA"]], index_by_id[obs["landmarkB"]]
        i, j = (i_raw, j_raw) if i_raw < j_raw else (j_raw, i_raw)
        id_a, id_b = landmark_ids[i], landmark_ids[j]
        pa, pb = by_id[id_a], by_id[id_b]
        true_km = math.hypot(pa[0] - pb[0], pa[1] - pb[1])
        conf = int(obs.get("confidence", 2))
        w = (1.25 if conf == 3 else 0.75 if conf == 1 else 1.0) if weight_by_confidence else 1.0
        edges.append(
            _Edge(
                i=i,
                j=j,
                id_a=id_a,
                id_b=id_b,
                estimated_km=float(obs["estimatedKm"]),
                true_km=true_km,
                weight=w,
                confidence=conf,
            )
        )
    edges.sort(key=lambda e: (e.i, e.j))

    connectivity = analyze_connectivity(landmark_ids, edges)
    degree_by_id = {lid: 0 for lid in landmark_ids}
    for e in edges:
        degree_by_id[e.id_a] += 1
        degree_by_id[e.id_b] += 1

    observed_ids = [lid for lid in landmark_ids if degree_by_id[lid] > 0]
    obs_idx_map = {lid: idx for idx, lid in enumerate(observed_ids)}
    m = len(observed_ids)

    if m < 2 or len(edges) == 0:
        return {
            "cityId": city["id"],
            "solverMode": solver_mode,
            "landmarks": [
                {
                    "id": lm["id"],
                    "truePos": {"x": by_id[lm["id"]][0], "y": by_id[lm["id"]][1]},
                    "mentalPos": {"x": by_id[lm["id"]][0], "y": by_id[lm["id"]][1]},
                    "displacement": {"x": 0.0, "y": 0.0},
                    "displacementKm": 0.0,
                    "uncertaintyKm": None,
                    "degree": 0,
                    "constraintLevel": "unobserved",
                }
                for lm in city["landmarks"]
            ],
            "edgeResiduals": [],
            "connectivity": connectivity,
            "rawStress": 0.0,
            "stress1": 0.0,
            "rmseFitKm": 0.0,
            "converged": True,
            "iterations": 0,
            "restarts": 0,
            "multiStartStressSpread": 0.0,
            "procrustes": {
                "aligned": [],
                "rotationMatrix": [[1.0, 0.0], [0.0, 1.0]],
                "translation": {"x": 0.0, "y": 0.0},
                "wasReflected": False,
                "diagnosticScaleRatio": 1.0,
                "rmsdKm": 0.0,
            },
            "overallScaleFactor": 1.0,
            "meanAbsErrorKm": 0.0,
            "meanSignedErrorKm": 0.0,
            "medianRelativeError": 0.0,
        }

    u_idx = np.array([obs_idx_map[e.id_a] for e in edges], dtype=np.int64)
    v_idx = np.array([obs_idx_map[e.id_b] for e in edges], dtype=np.int64)
    d_vec = np.array([e.estimated_km for e in edges], dtype=np.float64)
    w_vec = np.array([e.weight for e in edges], dtype=np.float64)

    v_mat = np.zeros((m, m), dtype=np.float64)
    for u, v, w in zip(u_idx, v_idx, w_vec):
        v_mat[u, v] -= w
        v_mat[v, u] -= w
        v_mat[u, u] += w
        v_mat[v, v] += w

    mean_dist = float(np.mean(d_vec))
    weighted_dist_sq_sum = float(np.sum(w_vec * d_vec * d_vec))
    total_weight = float(np.sum(w_vec))

    v_pinv = np.linalg.pinv(v_mat, rcond=1e-10)
    rng = np.random.default_rng(seed)

    true_obs_pts = np.array([by_id[lid] for lid in observed_ids], dtype=np.float64)
    scale_ratios = [e.estimated_km / e.true_km for e in edges if e.true_km > 0.1]
    init_scale = _median(scale_ratios) if scale_ratios else 1.0
    topo_warm_init = true_obs_pts * init_scale

    components: list[list[str]] = connectivity["components"]

    def align_to_true(raw_coords: np.ndarray) -> tuple[np.ndarray, dict[str, Any]]:
        if len(components) <= 1:
            res = align_procrustes_rigid(raw_coords, true_obs_pts)
            return res["aligned"], res
        out = np.zeros_like(raw_coords)
        main_proc = align_procrustes_rigid(raw_coords, true_obs_pts)
        for c_i, comp_ids in enumerate(components):
            idxs = [obs_idx_map[lid] for lid in comp_ids]
            res = align_procrustes_rigid(raw_coords[idxs], true_obs_pts[idxs])
            if c_i == 0:
                main_proc = res
            out[idxs] = res["aligned"]
        return out, main_proc

    runs: list[dict[str, Any]] = []
    for r in range(restarts):
        if r == 0:
            init = _classical_mds_init(m, u_idx, v_idx, d_vec, rng)
        elif r == 1:
            init = topo_warm_init.copy()
        else:
            init = rng.normal(0.0, max(1.0, mean_dist * 0.6), size=(m, 2))

        coords, stress, iters, conv = _solve_smacof_run(
            m, u_idx, v_idx, d_vec, w_vec, v_pinv, init, max_iterations, tolerance
        )
        aligned, proc = align_to_true(coords)
        runs.append(
            {
                "coords": coords,
                "stress": stress,
                "iterations": iters,
                "converged": conv,
                "aligned": aligned,
                "procrustes": proc,
            }
        )

    runs.sort(key=lambda r: r["stress"])
    min_stress = runs[0]["stress"]
    median_stress = _median([r["stress"] for r in runs])
    stress_spread = max(0.0, median_stress - min_stress)

    if solver_mode == "pure-stress":
        tie_tol = max(min_stress * 0.02, 0.005 * len(edges))
        tied = [r for r in runs if r["stress"] <= min_stress + tie_tol]
        tied.sort(key=lambda r: r["procrustes"]["rmsdKm"])
        best = tied[0]
    elif solver_mode == "topology-basin":
        scored = sorted(
            runs,
            key=lambda r: r["stress"] + 0.025 * m * (r["procrustes"]["rmsdKm"] ** 2),
        )
        best = scored[0]
    else:
        coords, stress, iters, conv = _solve_weak_prior_run(
            m, u_idx, v_idx, d_vec, w_vec, topo_warm_init, topo_warm_init, prior_alpha, max_iterations, tolerance
        )
        aligned, proc = align_to_true(coords)
        best = {
            "coords": coords,
            "stress": stress,
            "iterations": iters,
            "converged": conv,
            "aligned": aligned,
            "procrustes": proc,
        }

    aligned_obs: np.ndarray = best["aligned"]
    main_proc = best["procrustes"]

    # Multi-start positional uncertainty
    stress_thresh = best["stress"] * 1.15 + 1e-4
    near_opt = [r for r in runs if r["stress"] <= stress_thresh][:8]
    aligned_restarts: list[np.ndarray] = []
    for run in near_opt:
        if len(components) <= 1:
            aligned_restarts.append(align_procrustes_rigid(run["coords"], aligned_obs)["aligned"])
        else:
            out = np.zeros_like(aligned_obs)
            for comp_ids in components:
                idxs = [obs_idx_map[lid] for lid in comp_ids]
                out[idxs] = align_procrustes_rigid(run["coords"][idxs], aligned_obs[idxs])["aligned"]
            aligned_restarts.append(out)

    bridge_endpoints: set[str] = set()
    for bu, bv in connectivity["bridges"]:
        bridge_endpoints.add(bu)
        bridge_endpoints.add(bv)

    pos_by_id: dict[str, tuple[float, float]] = {}
    unc_by_id: dict[str, float] = {}

    for i, lid in enumerate(observed_ids):
        pos_by_id[lid] = (float(aligned_obs[i, 0]), float(aligned_obs[i, 1]))
        if len(aligned_restarts) > 1:
            pts_i = np.array([ar[i] for ar in aligned_restarts], dtype=np.float64)
            mean_i = pts_i.mean(axis=0)
            var_sum = float(np.mean(np.sum((pts_i - mean_i) ** 2, axis=1)))
        else:
            var_sum = 0.0
        ms_std = math.sqrt(var_sum)

        inc = [e for e in edges if e.id_a == lid or e.id_b == lid]
        if inc:
            res_sq = sum(
                (math.hypot(*(aligned_obs[obs_idx_map[e.id_a]] - aligned_obs[obs_idx_map[e.id_b]])) - e.estimated_km) ** 2
                for e in inc
            )
            local_rms = math.sqrt(res_sq / len(inc))
        else:
            local_rms = 0.0

        deg = degree_by_id[lid]
        penalty = (
            mean_dist * 0.45
            if deg == 1
            else mean_dist * 0.18
            if deg == 2
            else mean_dist * 0.22
            if lid in bridge_endpoints
            else 0.0
        )
        unc_by_id[lid] = math.sqrt(ms_std * ms_std + local_rms * local_rms * 0.5) + penalty

    landmarks_out: list[dict[str, Any]] = []
    for lm in city["landmarks"]:
        lid = lm["id"]
        tx, ty = by_id[lid]
        deg = degree_by_id[lid]
        if deg == 0:
            landmarks_out.append(
                {
                    "id": lid,
                    "truePos": {"x": tx, "y": ty},
                    "mentalPos": {"x": tx, "y": ty},
                    "displacement": {"x": 0.0, "y": 0.0},
                    "displacementKm": 0.0,
                    "uncertaintyKm": None,
                    "degree": 0,
                    "constraintLevel": "unobserved",
                }
            )
        else:
            mx, my = pos_by_id[lid]
            dx, dy = mx - tx, my - ty
            level = (
                "under-constrained"
                if (deg < 2 or lid in bridge_endpoints)
                else "weakly-constrained"
                if deg == 2
                else "well-constrained"
            )
            landmarks_out.append(
                {
                    "id": lid,
                    "truePos": {"x": tx, "y": ty},
                    "mentalPos": {"x": mx, "y": my},
                    "displacement": {"x": dx, "y": dy},
                    "displacementKm": math.hypot(dx, dy),
                    "uncertaintyKm": unc_by_id[lid],
                    "degree": deg,
                    "constraintLevel": level,
                }
            )

    edge_residuals: list[dict[str, Any]] = []
    for e in edges:
        pa, pb = pos_by_id[e.id_a], pos_by_id[e.id_b]
        rec_km = math.hypot(pa[0] - pb[0], pa[1] - pb[1])
        perc_err = e.estimated_km - e.true_km
        rel_err = perc_err / e.true_km if e.true_km > 1e-6 else 0.0
        edge_residuals.append(
            {
                "idA": e.id_a,
                "idB": e.id_b,
                "estimatedKm": e.estimated_km,
                "reconstructedKm": rec_km,
                "trueKm": e.true_km,
                "mdsResidualKm": rec_km - e.estimated_km,
                "perceptionErrorKm": perc_err,
                "relativeError": rel_err,
                "isCrossBarrier": _is_cross_barrier(city, e.id_a, e.id_b, lm_by_id),
                "zonePair": _classify_zone_pair(e.id_a, e.id_b, lm_by_id),
            }
        )

    stress1 = math.sqrt(best["stress"] / weighted_dist_sq_sum) if weighted_dist_sq_sum > 1e-12 else 0.0
    rmse_fit = math.sqrt(best["stress"] / total_weight) if total_weight > 0.0 else 0.0
    ratios = [r["estimatedKm"] / r["trueKm"] for r in edge_residuals if r["trueKm"] > 0.1]
    overall_scale = _median(ratios) if ratios else 1.0
    n_er = max(1, len(edge_residuals))
    mean_abs_err = sum(abs(r["perceptionErrorKm"]) for r in edge_residuals) / n_er
    mean_signed_err = sum(r["perceptionErrorKm"] for r in edge_residuals) / n_er
    median_rel_err = _median([r["relativeError"] for r in edge_residuals])

    proc_json = {
        "aligned": [{"x": float(p[0]), "y": float(p[1])} for p in main_proc["aligned"]],
        "rotationMatrix": main_proc["rotationMatrix"],
        "translation": main_proc["translation"],
        "wasReflected": main_proc["wasReflected"],
        "diagnosticScaleRatio": main_proc["diagnosticScaleRatio"],
        "rmsdKm": main_proc["rmsdKm"],
    }

    return {
        "cityId": city["id"],
        "solverMode": solver_mode,
        "landmarks": landmarks_out,
        "edgeResiduals": edge_residuals,
        "connectivity": connectivity,
        "rawStress": float(best["stress"]),
        "stress1": stress1,
        "rmseFitKm": rmse_fit,
        "converged": bool(best["converged"]),
        "iterations": int(best["iterations"]),
        "restarts": int(restarts),
        "multiStartStressSpread": stress_spread,
        "procrustes": proc_json,
        "overallScaleFactor": overall_scale,
        "meanAbsErrorKm": mean_abs_err,
        "meanSignedErrorKm": mean_signed_err,
        "medianRelativeError": median_rel_err,
    }
