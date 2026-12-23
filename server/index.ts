import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import { aggregateGroupSessions } from '../src/core/group';
import { CITIES } from '../src/data/cities';
import type { CityId, FamiliarityLevel, GroupAggregationResult, SolverMode, TransportMode } from '../src/types';
import {
  getCityCounts,
  getDb,
  listSessionsForCity,
  saveAnonymousSession,
  type SaveSessionPayload,
} from './db';

const PORT = Number(process.env.PORT ?? 3001);
const app = express();

app.use(cors());
app.use(express.json({ limit: '1mb' }));

const VALID_CITIES = new Set<string>(Object.keys(CITIES));
const VALID_FAMILIARITY = new Set<FamiliarityLevel>(['visitor', 'occasional', 'familiar', 'local']);
const VALID_TRANSPORT = new Set<TransportMode>(['transit', 'driving', 'walking_cycling', 'mixed']);

const db = getDb();

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, counts: getCityCounts(db) });
});

app.post('/api/sessions', (req, res) => {
  try {
    const body = req.body as Partial<SaveSessionPayload>;
    if (!body || typeof body.sessionId !== 'string' || body.sessionId.length < 6) {
      res.status(400).json({ error: 'Invalid sessionId' });
      return;
    }
    if (!body.cityId || !VALID_CITIES.has(body.cityId)) {
      res.status(400).json({ error: 'Invalid cityId' });
      return;
    }
    if (!body.familiarity || !VALID_FAMILIARITY.has(body.familiarity)) {
      res.status(400).json({ error: 'Invalid familiarity' });
      return;
    }
    if (!body.transportMode || !VALID_TRANSPORT.has(body.transportMode)) {
      res.status(400).json({ error: 'Invalid transportMode' });
      return;
    }
    if (!Array.isArray(body.observations) || body.observations.length === 0) {
      res.status(400).json({ error: 'observations array is required' });
      return;
    }

    saveAnonymousSession(db, {
      sessionId: body.sessionId,
      cityId: body.cityId as CityId,
      familiarity: body.familiarity,
      longTermResident: Boolean(body.longTermResident),
      transportMode: body.transportMode,
      observations: body.observations,
    });

    res.status(201).json({ saved: true, sessionId: body.sessionId });
  } catch (err) {
    console.error('[POST /api/sessions]', err);
    res.status(500).json({ error: 'Failed to save session' });
  }
});

app.get('/api/group/:cityId', (req, res) => {
  try {
    const cityId = req.params.cityId as CityId;
    if (!VALID_CITIES.has(cityId)) {
      res.status(404).json({ error: 'Unknown city' });
      return;
    }

    const comparison = String(req.query.comparison ?? 'all');
    const rawSolverMode = String(req.query.solverMode ?? 'topology-basin');
    const solverMode: SolverMode =
      rawSolverMode === 'pure-stress' || rawSolverMode === 'weak-prior'
        ? rawSolverMode
        : 'topology-basin';
    const city = CITIES[cityId];
    const sessions = listSessionsForCity(db, cityId);

    const cohorts: Array<{ key: string; label: string; result: GroupAggregationResult }> = [];

    if (comparison === 'local-vs-visitor') {
      const locals = sessions.filter((s) => s.familiarity === 'local' || s.longTermResident);
      const visitors = sessions.filter((s) => s.familiarity === 'visitor' || s.familiarity === 'occasional');
      cohorts.push({
        key: 'local',
        label: 'local',
        result: aggregateGroupSessions(city, locals, 'local', solverMode),
      });
      cohorts.push({
        key: 'visitor',
        label: 'visitor',
        result: aggregateGroupSessions(city, visitors, 'visitor', solverMode),
      });
    } else if (comparison === 'long-vs-short') {
      const longTerm = sessions.filter((s) => s.longTermResident);
      const shortTerm = sessions.filter((s) => !s.longTermResident);
      cohorts.push({
        key: 'longTerm',
        label: 'longTerm',
        result: aggregateGroupSessions(city, longTerm, 'longTerm', solverMode),
      });
      cohorts.push({
        key: 'shortTerm',
        label: 'shortTerm',
        result: aggregateGroupSessions(city, shortTerm, 'shortTerm', solverMode),
      });
    } else if (comparison === 'transit-vs-driving') {
      const transit = sessions.filter((s) => s.transportMode === 'transit');
      const driving = sessions.filter((s) => s.transportMode === 'driving');
      cohorts.push({
        key: 'transit',
        label: 'transit',
        result: aggregateGroupSessions(city, transit, 'transit', solverMode),
      });
      cohorts.push({
        key: 'driving',
        label: 'driving',
        result: aggregateGroupSessions(city, driving, 'driving', solverMode),
      });
    } else if (comparison === 'familiarity') {
      const levels: FamiliarityLevel[] = ['local', 'familiar', 'occasional', 'visitor'];
      for (const lvl of levels) {
        const subset = sessions.filter((s) => s.familiarity === lvl);
        cohorts.push({
          key: lvl,
          label: lvl,
          result: aggregateGroupSessions(city, subset, lvl, solverMode),
        });
      }
    } else {
      cohorts.push({
        key: 'all',
        label: 'all',
        result: aggregateGroupSessions(city, sessions, 'all', solverMode),
      });
    }

    res.json({
      cityId,
      comparison,
      totalSessions: sessions.length,
      countsByCity: getCityCounts(db),
      cohorts,
    });
  } catch (err) {
    console.error('[GET /api/group/:cityId]', err);
    res.status(500).json({ error: 'Failed to aggregate group study' });
  }
});

// Serve built static assets in production if dist/ exists
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`MindAtlas API server listening on http://localhost:${PORT}`);
});
