"""WGS84 local tangent-plane metric projection (km), matching src/core/projection/index.ts."""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

DEG_TO_RAD = math.pi / 180.0
WGS84_A_KM = 6378.137
WGS84_E2 = 0.0066943799901413165


@dataclass(frozen=True)
class LocalProjection:
    origin_lat: float
    origin_lng: float
    km_per_deg_lat: float
    km_per_deg_lng: float

    def project(self, lat: float, lng: float) -> tuple[float, float]:
        return (
            (lng - self.origin_lng) * self.km_per_deg_lng,
            (lat - self.origin_lat) * self.km_per_deg_lat,
        )


def create_local_projection(origin_lat: float, origin_lng: float) -> LocalProjection:
    phi = origin_lat * DEG_TO_RAD
    sin_phi = math.sin(phi)
    cos_phi = math.cos(phi)
    denom = math.sqrt(1.0 - WGS84_E2 * sin_phi * sin_phi)

    r_m = (WGS84_A_KM * (1.0 - WGS84_E2)) / (denom * denom * denom)
    r_n = WGS84_A_KM / denom

    return LocalProjection(
        origin_lat=origin_lat,
        origin_lng=origin_lng,
        km_per_deg_lat=r_m * DEG_TO_RAD,
        km_per_deg_lng=r_n * cos_phi * DEG_TO_RAD,
    )


def project_city_landmarks(city: dict[str, Any]) -> tuple[LocalProjection, dict[str, tuple[float, float]]]:
    center = city["center"]
    proj = create_local_projection(float(center["lat"]), float(center["lng"]))
    by_id: dict[str, tuple[float, float]] = {}
    for lm in city["landmarks"]:
        by_id[lm["id"]] = proj.project(float(lm["lat"]), float(lm["lng"]))
    return proj, by_id
