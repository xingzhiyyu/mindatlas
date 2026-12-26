"""Rigid Orthogonal Procrustes alignment (O(2), NO scaling), matching src/core/procrustes/index.ts."""

from __future__ import annotations

import math
from typing import Any

import numpy as np


def align_procrustes_rigid(
    source: np.ndarray,
    target: np.ndarray,
    weights: np.ndarray | None = None,
) -> dict[str, Any]:
    """
    Align source (N, 2) onto target (N, 2) via optimal orthogonal matrix R in O(2)
    and translation t (strictly NO scaling, s = 1) to preserve overall city-size bias.
    """
    n = source.shape[0]
    if n == 0 or target.shape[0] != n:
        return {
            "aligned": source.copy(),
            "rotationMatrix": [[1.0, 0.0], [0.0, 1.0]],
            "translation": {"x": 0.0, "y": 0.0},
            "wasReflected": False,
            "diagnosticScaleRatio": 1.0,
            "rmsdKm": 0.0,
        }

    w = np.ones(n, dtype=np.float64) if weights is None else np.asarray(weights, dtype=np.float64)
    w_sum = float(np.sum(w))
    if w_sum <= 0.0:
        w_sum = 1.0

    s_mean = (w[:, None] * source).sum(axis=0) / w_sum
    t_mean = (w[:, None] * target).sum(axis=0) / w_sum

    xc = source - s_mean
    yc = target - t_mean

    # H = X_c^T W Y_c (2x2)
    h = (xc * w[:, None]).T @ yc
    u, _, vt = np.linalg.svd(h)
    # R = V * U^T maps column vectors: p' = R @ (p - s_mean) + t_mean
    r = vt.T @ u.T
    det_r = float(r[0, 0] * r[1, 1] - r[0, 1] * r[1, 0])
    was_reflected = det_r < 0.0

    aligned = (xc @ r.T) + t_mean
    diff = aligned - target
    sq_err = float(np.sum(w * np.sum(diff * diff, axis=1)))

    trans = t_mean - (r @ s_mean)

    norm_source_sq = float(np.sum(w * np.sum(xc * xc, axis=1)))
    norm_target_sq = float(np.sum(w * np.sum(yc * yc, axis=1)))
    diag_scale = math.sqrt(norm_source_sq / norm_target_sq) if norm_target_sq > 1e-12 else 1.0

    return {
        "aligned": aligned,
        "rotationMatrix": [
            [float(r[0, 0]), float(r[0, 1])],
            [float(r[1, 0]), float(r[1, 1])],
        ],
        "translation": {"x": float(trans[0]), "y": float(trans[1])},
        "wasReflected": was_reflected,
        "diagnosticScaleRatio": diag_scale,
        "rmsdKm": math.sqrt(sq_err / w_sum),
    }
