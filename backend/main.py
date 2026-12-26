"""MindAtlas FastAPI application entry point.

Serves:
  - GET  /api/health
  - POST /api/sessions       (Pydantic validated + sliding-window IP rate limited)
  - GET  /api/group/{city_id} (Cohort aggregation via NumPy Metric MDS + rigid Procrustes)
  - GET  /docs, /redoc       (Interactive OpenAPI documentation)
  - Static frontend bundle from dist/ (with /maps/ no-cache ETag revalidation + SPA fallback)
"""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .core.group import aggregate_group_sessions
from .db import DEFAULT_DB_PATH, get_city_counts, init_db, list_sessions_for_city, save_anonymous_session
from .rate_limit import RateLimitRule, SlidingWindowRateLimiter
from .schemas import HealthOut, SaveSessionIn, SaveSessionOut, SolverMode

BACKEND_DIR = Path(__file__).resolve().parent
ROOT_DIR = BACKEND_DIR.parent
CITIES_PATH = BACKEND_DIR / "cities.json"
DIST_DIR = ROOT_DIR / "dist"


def load_cities() -> dict[str, dict[str, Any]]:
    with CITIES_PATH.open("r", encoding="utf-8") as f:
        return json.load(f)


def _extract_client_ip(request: Request) -> str:
    xff = request.headers.get("x-forwarded-for")
    if xff:
        first = xff.split(",")[0].strip()
        if first:
            return first
    xri = request.headers.get("x-real-ip")
    if xri:
        return xri.strip()
    return request.client.host if request.client else "unknown"


def create_app(
    *,
    db_path: str | Path = DEFAULT_DB_PATH,
    rate_limiter: SlidingWindowRateLimiter | None = None,
) -> FastAPI:
    cities = load_cities()
    landmarks_by_city = {cid: {lm["id"] for lm in cfg["landmarks"]} for cid, cfg in cities.items()}
    conn: sqlite3.Connection = init_db(db_path)

    limiter = rate_limiter or SlidingWindowRateLimiter(
        [
            RateLimitRule(window_sec=10 * 60, max_requests=8),
            RateLimitRule(window_sec=60 * 60, max_requests=24),
        ]
    )

    app = FastAPI(
        title="MindAtlas API",
        description="Cognitive cartography backend: anonymous distance estimation storage & collective mental map reconstruction (Metric MDS + Rigid Procrustes).",
        version="2.0.0",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Expose db connection on app.state for tests / tooling
    app.state.db = conn
    app.state.cities = cities

    @app.get("/api/health", response_model=HealthOut, tags=["system"])
    def health() -> HealthOut:
        return HealthOut(ok=True, engine="fastapi", counts=get_city_counts(conn))

    @app.post("/api/sessions", response_model=SaveSessionOut, status_code=201, tags=["sessions"])
    def post_session(payload: SaveSessionIn, request: Request, response: Response) -> SaveSessionOut:
        client_ip = _extract_client_ip(request)
        rl = limiter.check(client_ip)
        if not rl.allowed:
            return JSONResponse(
                status_code=429,
                headers={"Retry-After": str(rl.retry_after_sec)},
                content={
                    "error": "Too many submissions from this IP. Please try again later.",
                    "retryAfterSec": rl.retry_after_sec,
                },
            )  # type: ignore[return-value]

        if payload.cityId not in cities:
            raise HTTPException(status_code=400, detail="Invalid cityId")

        valid_lms = landmarks_by_city[payload.cityId]
        for idx, obs in enumerate(payload.observations):
            if obs.landmarkA not in valid_lms or obs.landmarkB not in valid_lms:
                raise HTTPException(
                    status_code=400,
                    detail=f"Unknown landmark ID for city '{payload.cityId}' at index {idx}",
                )

        save_anonymous_session(conn, payload.model_dump())
        response.status_code = 201
        return SaveSessionOut(saved=True, sessionId=payload.sessionId)

    @app.get("/api/group/{city_id}", tags=["group-research"])
    def get_group_study(
        city_id: str,
        comparison: str = Query(default="all"),
        solverMode: SolverMode = Query(default="topology-basin"),
    ) -> dict[str, Any]:
        if city_id not in cities:
            raise HTTPException(status_code=404, detail="Unknown city")

        city = cities[city_id]
        sessions = list_sessions_for_city(conn, city_id)
        cohorts: list[dict[str, Any]] = []

        if comparison == "local-vs-visitor":
            locals_ = [s for s in sessions if s["familiarity"] == "local" or s["longTermResident"]]
            visitors = [s for s in sessions if s["familiarity"] in ("visitor", "occasional")]
            cohorts.append({"key": "local", "label": "local", "result": aggregate_group_sessions(city, locals_, "local", solverMode)})
            cohorts.append({"key": "visitor", "label": "visitor", "result": aggregate_group_sessions(city, visitors, "visitor", solverMode)})
        elif comparison == "long-vs-short":
            long_term = [s for s in sessions if s["longTermResident"]]
            short_term = [s for s in sessions if not s["longTermResident"]]
            cohorts.append({"key": "longTerm", "label": "longTerm", "result": aggregate_group_sessions(city, long_term, "longTerm", solverMode)})
            cohorts.append({"key": "shortTerm", "label": "shortTerm", "result": aggregate_group_sessions(city, short_term, "shortTerm", solverMode)})
        elif comparison == "transit-vs-driving":
            transit = [s for s in sessions if s["transportMode"] == "transit"]
            driving = [s for s in sessions if s["transportMode"] == "driving"]
            cohorts.append({"key": "transit", "label": "transit", "result": aggregate_group_sessions(city, transit, "transit", solverMode)})
            cohorts.append({"key": "driving", "label": "driving", "result": aggregate_group_sessions(city, driving, "driving", solverMode)})
        elif comparison == "familiarity":
            for lvl in ("local", "familiar", "occasional", "visitor"):
                subset = [s for s in sessions if s["familiarity"] == lvl]
                cohorts.append({"key": lvl, "label": lvl, "result": aggregate_group_sessions(city, subset, lvl, solverMode)})
        else:
            cohorts.append({"key": "all", "label": "all", "result": aggregate_group_sessions(city, sessions, "all", solverMode)})

        return {
            "cityId": city_id,
            "comparison": comparison,
            "totalSessions": len(sessions),
            "countsByCity": get_city_counts(conn),
            "cohorts": cohorts,
        }

    # Serve built Vite production assets + maps + SPA fallback if dist/ exists
    if DIST_DIR.exists():
        assets_dir = DIST_DIR / "assets"
        maps_dir = DIST_DIR / "maps"
        if assets_dir.exists():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")
        if maps_dir.exists():
            @app.get("/maps/{filename:path}", include_in_schema=False)
            def serve_map_json(filename: str) -> Response:
                target = (maps_dir / filename).resolve()
                if not str(target).startswith(str(maps_dir.resolve())) or not target.is_file():
                    raise HTTPException(status_code=404, detail="Map file not found")
                return FileResponse(target, headers={"Cache-Control": "public, no-cache"})

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str) -> Response:
            if full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="API endpoint not found")
            candidate = (DIST_DIR / full_path).resolve()
            if full_path and str(candidate).startswith(str(DIST_DIR.resolve())) and candidate.is_file():
                return FileResponse(candidate)
            return FileResponse(DIST_DIR / "index.html", headers={"Cache-Control": "public, max-age=0"})

    return app


app = create_app()
