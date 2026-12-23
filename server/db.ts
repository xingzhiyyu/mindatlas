import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  CityId,
  FamiliarityLevel,
  GroupSessionRecord,
  ResponseStatus,
  TransportMode,
} from '../src/types';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'mindatlas.sqlite');

let dbInstance: DatabaseSync | null = null;

export function getDb(customPath?: string): DatabaseSync {
  if (dbInstance && !customPath) return dbInstance;

  const targetPath = customPath ?? DB_PATH;
  if (targetPath !== ':memory:') {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }

  const db = new DatabaseSync(targetPath);
  db.exec(`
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
  `);

  if (!customPath) {
    dbInstance = db;
  }
  return db;
}

export interface SaveSessionPayload {
  sessionId: string;
  cityId: CityId;
  familiarity: FamiliarityLevel;
  longTermResident: boolean;
  transportMode: TransportMode;
  observations: Array<{
    landmarkA: string;
    landmarkB: string;
    estimatedKm: number | null;
    status: ResponseStatus;
    confidence: 1 | 2 | 3;
    responseTimeMs: number;
    questionOrder: number;
  }>;
}

export function saveAnonymousSession(db: DatabaseSync, payload: SaveSessionPayload): void {
  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    const upsertSession = db.prepare(`
      INSERT INTO sessions (session_id, city_id, familiarity, long_term_resident, transport_mode, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(session_id) DO UPDATE SET
        familiarity = excluded.familiarity,
        long_term_resident = excluded.long_term_resident,
        transport_mode = excluded.transport_mode,
        updated_at = excluded.updated_at
    `);
    upsertSession.run(
      payload.sessionId,
      payload.cityId,
      payload.familiarity,
      payload.longTermResident ? 1 : 0,
      payload.transportMode,
      now,
      now,
    );

    const deleteOld = db.prepare('DELETE FROM responses WHERE session_id = ?');
    deleteOld.run(payload.sessionId);

    const insertResp = db.prepare(`
      INSERT INTO responses (
        session_id, landmark_a, landmark_b, estimated_km, status,
        confidence, response_time_ms, question_order, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const obs of payload.observations) {
      insertResp.run(
        payload.sessionId,
        obs.landmarkA,
        obs.landmarkB,
        obs.estimatedKm,
        obs.status,
        obs.confidence,
        Math.max(0, Math.round(obs.responseTimeMs)),
        obs.questionOrder,
        now,
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function listSessionsForCity(db: DatabaseSync, cityId: CityId): GroupSessionRecord[] {
  const sessionRows = db
    .prepare(
      `SELECT session_id, city_id, familiarity, long_term_resident, transport_mode, created_at
       FROM sessions WHERE city_id = ? ORDER BY created_at DESC`,
    )
    .all(cityId) as Array<{
    session_id: string;
    city_id: string;
    familiarity: string;
    long_term_resident: number;
    transport_mode: string;
    created_at: string;
  }>;

  if (sessionRows.length === 0) return [];

  const respStmt = db.prepare(
    `SELECT landmark_a, landmark_b, estimated_km, status, confidence, response_time_ms, question_order
     FROM responses WHERE session_id = ? ORDER BY question_order ASC`,
  );

  return sessionRows.map((row) => {
    const obsRows = respStmt.all(row.session_id) as Array<{
      landmark_a: string;
      landmark_b: string;
      estimated_km: number | null;
      status: string;
      confidence: number;
      response_time_ms: number;
      question_order: number;
    }>;

    return {
      sessionId: row.session_id,
      cityId: row.city_id as CityId,
      familiarity: row.familiarity as FamiliarityLevel,
      longTermResident: row.long_term_resident === 1,
      transportMode: row.transport_mode as TransportMode,
      createdAt: row.created_at,
      observations: obsRows.map((o) => ({
        landmarkA: o.landmark_a,
        landmarkB: o.landmark_b,
        estimatedKm: o.estimated_km,
        status: o.status as ResponseStatus,
        confidence: (o.confidence === 1 || o.confidence === 3 ? o.confidence : 2) as 1 | 2 | 3,
        responseTimeMs: o.response_time_ms,
        questionOrder: o.question_order,
      })),
    };
  });
}

export function getCityCounts(db: DatabaseSync): Record<string, number> {
  const rows = db
    .prepare('SELECT city_id, COUNT(*) as cnt FROM sessions GROUP BY city_id')
    .all() as Array<{ city_id: string; cnt: number }>;
  const counts: Record<string, number> = {};
  for (const r of rows) {
    counts[r.city_id] = Number(r.cnt);
  }
  return counts;
}
