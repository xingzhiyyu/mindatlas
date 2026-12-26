"""SQLite anonymous session storage for MindAtlas (100% compatible with existing mindatlas.sqlite)."""

from __future__ import annotations

import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = Path(os.environ.get("MINDATLAS_DB", str(ROOT_DIR / "data" / "mindatlas.sqlite")))


def init_db(db_path: str | Path = DEFAULT_DB_PATH) -> sqlite3.Connection:
    path_str = str(db_path)
    if path_str != ":memory:":
        Path(path_str).parent.mkdir(parents=True, exist_ok=True)

    conn = sqlite3.connect(path_str, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.executescript(
        """
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS sessions (
          session_id TEXT PRIMARY KEY,
          city_id TEXT NOT NULL,
          familiarity TEXT NOT NULL,
          long_term_resident INTEGER NOT NULL DEFAULT 0,
          transport_mode TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS responses (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          session_id TEXT NOT NULL,
          landmark_a TEXT NOT NULL,
          landmark_b TEXT NOT NULL,
          estimated_km REAL,
          status TEXT NOT NULL,
          confidence INTEGER NOT NULL DEFAULT 2,
          response_time_ms INTEGER NOT NULL DEFAULT 0,
          question_order INTEGER NOT NULL,
          created_at TEXT NOT NULL,
          FOREIGN KEY (session_id) REFERENCES sessions(session_id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_sessions_city ON sessions(city_id);
        CREATE INDEX IF NOT EXISTS idx_responses_session ON responses(session_id);
        """
    )
    return conn


def save_anonymous_session(conn: sqlite3.Connection, payload: dict[str, Any]) -> None:
    now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    with conn:
        conn.execute(
            """
            INSERT INTO sessions (
              session_id, city_id, familiarity, long_term_resident, transport_mode, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(session_id) DO UPDATE SET
              familiarity = excluded.familiarity,
              long_term_resident = excluded.long_term_resident,
              transport_mode = excluded.transport_mode,
              updated_at = excluded.updated_at
            """,
            (
                payload["sessionId"],
                payload["cityId"],
                payload["familiarity"],
                1 if payload.get("longTermResident") else 0,
                payload["transportMode"],
                now,
                now,
            ),
        )
        conn.execute("DELETE FROM responses WHERE session_id = ?", (payload["sessionId"],))
        conn.executemany(
            """
            INSERT INTO responses (
              session_id, landmark_a, landmark_b, estimated_km, status,
              confidence, response_time_ms, question_order, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    payload["sessionId"],
                    obs["landmarkA"],
                    obs["landmarkB"],
                    obs.get("estimatedKm"),
                    obs["status"],
                    int(obs.get("confidence", 2)),
                    max(0, round(float(obs.get("responseTimeMs", 0)))),
                    int(obs.get("questionOrder", idx + 1)),
                    now,
                )
                for idx, obs in enumerate(payload["observations"])
            ],
        )


def list_sessions_for_city(conn: sqlite3.Connection, city_id: str) -> list[dict[str, Any]]:
    session_rows = conn.execute(
        """
        SELECT session_id, city_id, familiarity, long_term_resident, transport_mode, created_at
        FROM sessions WHERE city_id = ? ORDER BY created_at DESC
        """,
        (city_id,),
    ).fetchall()

    result: list[dict[str, Any]] = []
    for row in session_rows:
        obs_rows = conn.execute(
            """
            SELECT landmark_a, landmark_b, estimated_km, status, confidence, response_time_ms, question_order
            FROM responses WHERE session_id = ? ORDER BY question_order ASC
            """,
            (row["session_id"],),
        ).fetchall()
        result.append(
            {
                "sessionId": row["session_id"],
                "cityId": row["city_id"],
                "familiarity": row["familiarity"],
                "longTermResident": row["long_term_resident"] == 1,
                "transportMode": row["transport_mode"],
                "createdAt": row["created_at"],
                "observations": [
                    {
                        "landmarkA": o["landmark_a"],
                        "landmarkB": o["landmark_b"],
                        "estimatedKm": o["estimated_km"],
                        "status": o["status"],
                        "confidence": o["confidence"] if o["confidence"] in (1, 3) else 2,
                        "responseTimeMs": o["response_time_ms"],
                        "questionOrder": o["question_order"],
                    }
                    for o in obs_rows
                ],
            }
        )
    return result


def get_city_counts(conn: sqlite3.Connection) -> dict[str, int]:
    rows = conn.execute("SELECT city_id, COUNT(*) AS cnt FROM sessions GROUP BY city_id").fetchall()
    return {str(r["city_id"]): int(r["cnt"]) for r in rows}
