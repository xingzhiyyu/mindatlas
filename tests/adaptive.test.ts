import { describe, expect, it } from 'vitest';
import { selectNextQuestion } from '../src/core/adaptive';
import { aggregateGroupSessions } from '../src/core/group';
import { analyzeConnectivity, buildDistanceMatrix } from '../src/core/matrix';
import { euclidean2D, projectCityLandmarks } from '../src/core/projection';
import { CITIES } from '../src/data/cities';
import type { DistanceObservation, GroupSessionRecord } from '../src/types';

describe('Adaptive questioning algorithm', () => {
  it('builds a connected spanning graph across all landmarks before focusing on rigidity & refinement', () => {
    const hk = CITIES['hong-kong'];
    const { byId } = projectCityLandmarks(hk);
    const obs: DistanceObservation[] = [];

    // Answer 32 adaptive questions
    for (let step = 1; step <= 32; step++) {
      const next = selectNextQuestion(hk, obs);
      expect(next).not.toBeNull();
      const d = euclidean2D(byId.get(next!.landmarkA)!, byId.get(next!.landmarkB)!);
      obs.push({
        id: `q-${step}`,
        landmarkA: next!.landmarkA,
        landmarkB: next!.landmarkB,
        estimatedKm: d,
        status: 'answered',
        confidence: 2,
        responseTimeMs: 2500,
        questionOrder: step,
        timestamp: step,
      });
    }

    const mat = buildDistanceMatrix(hk, obs);
    const conn = analyzeConnectivity(mat.landmarkIds, mat.edges);

    // After 19+ questions on 20 landmarks, all 20 landmarks should be connected in 1 component!
    expect(conn.observedLandmarks).toBe(hk.landmarks.length);
    expect(conn.isConnected).toBe(true);
    // And no duplicate pairs should ever be asked
    expect(conn.observedEdges).toBe(32);
  });

  it('downweights landmarks the user marks as unknown', () => {
    const hk = CITIES['hong-kong'];
    const { byId } = projectCityLandmarks(hk);
    const obs: DistanceObservation[] = [
      {
        id: 'q-1',
        landmarkA: 'central',
        landmarkB: 'sai-kung',
        estimatedKm: null,
        status: 'unknown_b',
        confidence: 1,
        responseTimeMs: 1800,
        questionOrder: 1,
        timestamp: 1,
      },
    ];

    for (let step = 2; step <= 18; step++) {
      const next = selectNextQuestion(hk, obs);
      expect(next).not.toBeNull();
      expect(next!.landmarkA).not.toBe('sai-kung');
      expect(next!.landmarkB).not.toBe('sai-kung');
      const d = euclidean2D(byId.get(next!.landmarkA)!, byId.get(next!.landmarkB)!);
      obs.push({
        id: `q-${step}`,
        landmarkA: next!.landmarkA,
        landmarkB: next!.landmarkB,
        estimatedKm: d,
        status: 'answered',
        confidence: 2,
        responseTimeMs: 2200,
        questionOrder: step,
        timestamp: step,
      });
    }
  });
});

describe('Group mental map aggregation', () => {
  it('computes both raw-distance aggregation and Procrustes-aligned individual aggregation with small-sample flags', () => {
    const hk = CITIES['hong-kong'];
    const { byId } = projectCityLandmarks(hk);
    const ids = ['central', 'tsim-sha-tsui', 'mong-kok', 'taikoo', 'causeway-bay'];

    const makeSession = (id: string, scale: number): GroupSessionRecord => {
      const observations: GroupSessionRecord['observations'] = [];
      let order = 1;
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          const d = euclidean2D(byId.get(ids[i])!, byId.get(ids[j])!) * scale;
          observations.push({
            landmarkA: ids[i],
            landmarkB: ids[j],
            estimatedKm: d,
            status: 'answered',
            confidence: 2,
            responseTimeMs: 3000,
            questionOrder: order++,
          });
        }
      }
      return {
        sessionId: id,
        cityId: 'hong-kong',
        familiarity: 'local',
        longTermResident: true,
        transportMode: 'transit',
        createdAt: new Date().toISOString(),
        observations,
      };
    };

    const sessions = [makeSession('s1', 1.1), makeSession('s2', 1.3), makeSession('s3', 1.2)];
    const agg = aggregateGroupSessions(hk, sessions, 'Locals');

    expect(agg.sessionCount).toBe(3);
    expect(agg.isStatisticallySmall).toBe(true);
    expect(agg.rawDistanceMap).not.toBeNull();
    expect(agg.rawDistanceMap!.overallScaleFactor).toBeCloseTo(1.2, 1);
    expect(agg.alignedIndividualCount).toBe(3);
    expect(agg.meanIndividualScale).toBeCloseTo(1.2, 1);
  });
});
