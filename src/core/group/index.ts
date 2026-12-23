import type {
  CityConfig,
  DistanceObservation,
  GroupAggregationResult,
  GroupAlignedLandmarkStat,
  GroupSessionRecord,
  Point2D,
  SolverMode,
} from '../../types';
import { pairKey } from '../matrix';
import { projectCityLandmarks } from '../projection';
import { reconstructMentalMap } from '../reconstruction';

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * Aggregate a cohort of anonymous user sessions into two complementary group mental maps:
 *  1. Raw pairwise distance aggregation: take median distance per landmark pair across cohort -> MDS
 *  2. Individual aligned-map aggregation: reconstruct each individual map, Procrustes-align (no scale)
 *     to real geometry, then compute per-landmark mean position and positional dispersion.
 */
export function aggregateGroupSessions(
  city: CityConfig,
  sessions: GroupSessionRecord[],
  cohortLabel: string,
  solverMode: SolverMode = 'topology-basin',
): GroupAggregationResult {
  const { byId } = projectCityLandmarks(city);
  const pairDistances = new Map<string, { a: string; b: string; values: number[] }>();
  let totalAnsweredEdges = 0;

  for (const session of sessions) {
    for (const obs of session.observations) {
      if (
        obs.status === 'answered' &&
        obs.estimatedKm !== null &&
        Number.isFinite(obs.estimatedKm) &&
        obs.estimatedKm > 0
      ) {
        totalAnsweredEdges++;
        const key = pairKey(obs.landmarkA, obs.landmarkB);
        const a = obs.landmarkA < obs.landmarkB ? obs.landmarkA : obs.landmarkB;
        const b = obs.landmarkA < obs.landmarkB ? obs.landmarkB : obs.landmarkA;
        let entry = pairDistances.get(key);
        if (!entry) {
          entry = { a, b, values: [] };
          pairDistances.set(key, entry);
        }
        entry.values.push(obs.estimatedKm);
      }
    }
  }

  // Method 1: Raw distance aggregation -> MDS
  let rawDistanceMap = null;
  if (pairDistances.size >= 3) {
    const aggObservations: DistanceObservation[] = [];
    let order = 1;
    for (const [key, entry] of pairDistances.entries()) {
      aggObservations.push({
        id: `agg-${key}`,
        landmarkA: entry.a,
        landmarkB: entry.b,
        estimatedKm: median(entry.values),
        status: 'answered',
        confidence: 2,
        responseTimeMs: 0,
        questionOrder: order++,
        timestamp: 0,
      });
    }
    rawDistanceMap = reconstructMentalMap(city, aggObservations, {
      restarts: 12,
      maxIterations: 350,
      solverMode,
    });
  }

  // Method 2: Individual reconstruction + rigid Procrustes alignment (no scale) -> aggregate positions
  const samplesByLandmark = new Map<string, Point2D[]>();
  for (const lm of city.landmarks) samplesByLandmark.set(lm.id, []);

  const individualScales: number[] = [];
  let alignedIndividualCount = 0;

  for (const session of sessions) {
    const answered: DistanceObservation[] = session.observations
      .filter((o) => o.status === 'answered' && o.estimatedKm !== null && o.estimatedKm > 0)
      .map((o, idx) => ({
        id: `${session.sessionId}-${idx}`,
        landmarkA: o.landmarkA,
        landmarkB: o.landmarkB,
        estimatedKm: o.estimatedKm,
        status: 'answered',
        confidence: o.confidence,
        responseTimeMs: o.responseTimeMs,
        questionOrder: o.questionOrder,
        timestamp: 0,
      }));

    if (answered.length < 4) continue;

    const rec = reconstructMentalMap(city, answered, {
      restarts: 8,
      maxIterations: 260,
      solverMode,
    });
    alignedIndividualCount++;
    individualScales.push(rec.overallScaleFactor);

    for (const lm of rec.landmarks) {
      if (lm.constraintLevel !== 'unobserved') {
        samplesByLandmark.get(lm.id)?.push(lm.mentalPos);
      }
    }
  }

  const alignedIndividualStats: GroupAlignedLandmarkStat[] = city.landmarks.map((lm) => {
    const trueP = byId.get(lm.id)!;
    const truePos = { x: trueP.x, y: trueP.y };
    const pts = samplesByLandmark.get(lm.id) ?? [];
    if (pts.length === 0) {
      return {
        id: lm.id,
        truePos,
        meanPos: truePos,
        stdX: 0,
        stdY: 0,
        sampleCount: 0,
        uncertaintyKm: Infinity,
      };
    }

    const mx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
    const my = pts.reduce((a, p) => a + p.y, 0) / pts.length;
    let vx = 0;
    let vy = 0;
    if (pts.length > 1) {
      for (const p of pts) {
        vx += (p.x - mx) ** 2;
        vy += (p.y - my) ** 2;
      }
      vx /= pts.length - 1;
      vy /= pts.length - 1;
    }
    const stdX = Math.sqrt(vx);
    const stdY = Math.sqrt(vy);
    return {
      id: lm.id,
      truePos,
      meanPos: { x: mx, y: my },
      stdX,
      stdY,
      sampleCount: pts.length,
      uncertaintyKm: Math.hypot(stdX, stdY),
    };
  });

  let meanIndividualScale: number | null = null;
  let scaleStdDev: number | null = null;
  if (individualScales.length > 0) {
    meanIndividualScale =
      individualScales.reduce((a, b) => a + b, 0) / individualScales.length;
    if (individualScales.length > 1) {
      const variance =
        individualScales.reduce((a, s) => a + (s - meanIndividualScale!) ** 2, 0) /
        (individualScales.length - 1);
      scaleStdDev = Math.sqrt(variance);
    } else {
      scaleStdDev = 0;
    }
  }

  return {
    cityId: city.id,
    cohortLabel,
    sessionCount: sessions.length,
    totalAnsweredEdges,
    isStatisticallySmall: sessions.length < 15,
    rawDistanceMap,
    alignedIndividualStats,
    alignedIndividualCount,
    meanIndividualScale,
    scaleStdDev,
  };
}
