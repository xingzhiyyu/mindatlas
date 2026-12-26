"""Comprehensive pytest suite for the MindAtlas FastAPI backend."""

from __future__ import annotations

from fastapi.testclient import TestClient

from backend.main import create_app
from backend.rate_limit import RateLimitRule, SlidingWindowRateLimiter


HK_CASE_OBSERVATIONS = [
    {"landmarkA": "mong-kok", "landmarkB": "central", "estimatedKm": 7.0, "status": "answered", "confidence": 3, "responseTimeMs": 2100, "questionOrder": 1},
    {"landmarkA": "mong-kok", "landmarkB": "taikoo", "estimatedKm": 8.0, "status": "answered", "confidence": 2, "responseTimeMs": 2400, "questionOrder": 2},
    {"landmarkA": "central", "landmarkB": "taikoo", "estimatedKm": 6.0, "status": "answered", "confidence": 3, "responseTimeMs": 1900, "questionOrder": 3},
    {"landmarkA": "mong-kok", "landmarkB": "tsim-sha-tsui", "estimatedKm": 2.0, "status": "answered", "confidence": 3, "responseTimeMs": 1500, "questionOrder": 4},
    {"landmarkA": "tsim-sha-tsui", "landmarkB": "central", "estimatedKm": 4.0, "status": "answered", "confidence": 3, "responseTimeMs": 1700, "questionOrder": 5},
    {"landmarkA": "tsim-sha-tsui", "landmarkB": "taikoo", "estimatedKm": 5.0, "status": "answered", "confidence": 2, "responseTimeMs": 2200, "questionOrder": 6},
]


def _make_client(max_req: int = 20) -> TestClient:
    app = create_app(
        db_path=":memory:",
        rate_limiter=SlidingWindowRateLimiter([RateLimitRule(window_sec=60, max_requests=max_req)]),
    )
    return TestClient(app)


def test_health_and_openapi_docs():
    client = _make_client()
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["ok"] is True
    assert body["engine"] == "fastapi"
    assert body["counts"] == {}

    assert client.get("/docs").status_code == 200
    assert client.get("/openapi.json").status_code == 200


def test_session_save_upsert_and_group_aggregation_modes():
    client = _make_client()
    payload = {
        "sessionId": "pytest-hk-001",
        "cityId": "hong-kong",
        "familiarity": "local",
        "longTermResident": True,
        "transportMode": "transit",
        "observations": HK_CASE_OBSERVATIONS,
    }
    res = client.post("/api/sessions", json=payload)
    assert res.status_code == 201
    assert res.json() == {"saved": True, "sessionId": "pytest-hk-001"}

    # Upsert same sessionId keeps count at 1
    res2 = client.post("/api/sessions", json={**payload, "familiarity": "familiar"})
    assert res2.status_code == 201
    assert client.get("/api/health").json()["counts"]["hong-kong"] == 1

    # Verify all 3 solver modes and all 5 comparisons return valid JSON (no NaN/Inf)
    for solver_mode in ("topology-basin", "pure-stress", "weak-prior"):
        g = client.get(f"/api/group/hong-kong?comparison=all&solverMode={solver_mode}")
        assert g.status_code == 200
        data = g.json()
        assert data["cityId"] == "hong-kong"
        assert data["totalSessions"] == 1
        cohort = data["cohorts"][0]["result"]
        assert cohort["sessionCount"] == 1
        assert cohort["alignedIndividualCount"] == 1
        raw_map = cohort["rawDistanceMap"]
        assert raw_map is not None
        assert raw_map["solverMode"] == solver_mode
        # Non-metric HK triangle (2 + 4 < 7) must yield strictly positive stress
        assert raw_map["rawStress"] > 0.05
        # Scale must be preserved (> 1.0 since user overestimated HK distances)
        assert raw_map["overallScaleFactor"] > 1.05
        assert len(raw_map["landmarks"]) == 20

    for comp in ("local-vs-visitor", "long-vs-short", "transit-vs-driving", "familiarity"):
        r = client.get(f"/api/group/hong-kong?comparison={comp}")
        assert r.status_code == 200
        assert len(r.json()["cohorts"]) >= 2


def test_validation_and_rate_limiting():
    client = _make_client(max_req=2)
    base = {
        "sessionId": "pytest-rl-001",
        "cityId": "beijing",
        "familiarity": "local",
        "longTermResident": True,
        "transportMode": "transit",
        "observations": [
            {"landmarkA": "tiananmen", "landmarkB": "guomao", "estimatedKm": 6.0, "status": "answered", "confidence": 2, "responseTimeMs": 1200, "questionOrder": 1}
        ],
    }

    # Invalid distance > 500 rejected with 422 by Pydantic before rate limit exhaustion
    bad_dist = {**base, "observations": [{**base["observations"][0], "estimatedKm": 9999}]}
    assert client.post("/api/sessions", json=bad_dist).status_code == 422

    # Unknown landmark rejected with 400
    bad_lm = {**base, "observations": [{**base["observations"][0], "landmarkB": "not-a-real-landmark"}]}
    assert client.post("/api/sessions", json=bad_lm).status_code == 400

    # Rate limit enforcement (2 allowed per IP; 3rd returns 429)
    headers_a = {"X-Forwarded-For": "203.0.113.10"}
    assert client.post("/api/sessions", json={**base, "sessionId": "pytest-rl-a1"}, headers=headers_a).status_code == 201
    assert client.post("/api/sessions", json={**base, "sessionId": "pytest-rl-a2"}, headers=headers_a).status_code == 201
    blocked = client.post("/api/sessions", json={**base, "sessionId": "pytest-rl-a3"}, headers=headers_a)
    assert blocked.status_code == 429
    assert "retry-after" in blocked.headers

    # Different IP is unaffected
    headers_b = {"X-Forwarded-For": "203.0.113.20"}
    assert client.post("/api/sessions", json={**base, "sessionId": "pytest-rl-b1"}, headers=headers_b).status_code == 201
