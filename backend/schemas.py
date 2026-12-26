"""Pydantic v2 API schemas for MindAtlas FastAPI backend."""

from __future__ import annotations

import math
from typing import Literal

from pydantic import BaseModel, Field, model_validator

FamiliarityLevel = Literal["visitor", "occasional", "familiar", "local"]
TransportMode = Literal["transit", "driving", "walking_cycling", "mixed"]
ResponseStatus = Literal["answered", "unknown_a", "unknown_b", "unknown_both", "no_idea"]
SolverMode = Literal["topology-basin", "pure-stress", "weak-prior"]


class ObservationIn(BaseModel):
    landmarkA: str = Field(..., min_length=1, max_length=64)
    landmarkB: str = Field(..., min_length=1, max_length=64)
    estimatedKm: float | None = None
    status: ResponseStatus
    confidence: Literal[1, 2, 3] = 2
    responseTimeMs: float = Field(default=0, ge=0)
    questionOrder: int = Field(default=1, ge=1)

    @model_validator(mode="after")
    def validate_pair_and_distance(self) -> "ObservationIn":
        if self.landmarkA == self.landmarkB:
            raise ValueError("landmarkA and landmarkB must be distinct")
        if self.status == "answered":
            if (
                self.estimatedKm is None
                or not math.isfinite(self.estimatedKm)
                or self.estimatedKm <= 0
                or self.estimatedKm > 500
            ):
                raise ValueError("estimatedKm must be a finite number in (0, 500]")
        elif self.estimatedKm is not None:
            raise ValueError("estimatedKm must be null for non-answered observations")
        return self


class SaveSessionIn(BaseModel):
    sessionId: str = Field(..., min_length=6, max_length=128)
    cityId: str = Field(..., min_length=2, max_length=32)
    familiarity: FamiliarityLevel
    longTermResident: bool = False
    transportMode: TransportMode
    observations: list[ObservationIn] = Field(..., min_length=1, max_length=250)


class SaveSessionOut(BaseModel):
    saved: bool
    sessionId: str


class HealthOut(BaseModel):
    ok: bool
    engine: str = "fastapi"
    counts: dict[str, int]
