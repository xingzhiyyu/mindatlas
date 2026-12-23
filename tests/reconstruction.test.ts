import { describe, expect, it } from 'vitest';
import { analyzeSpatialConsistency } from '../src/core/consistency';
import { alignProcrustesRigid } from '../src/core/procrustes';
import { euclidean2D, projectCityLandmarks } from '../src/core/projection';
import { reconstructMentalMap } from '../src/core/reconstruction';
import { HK_NON_METRIC_CASE_OBSERVATIONS } from '../src/data/caseStudies';
import { CITIES } from '../src/data/cities';
import type { DistanceObservation } from '../src/types';

describe('Spatial reconstruction (Weighted Metric MDS + Rigid Procrustes)', () => {
  it('recovers exact 2D layout when given noise-free true Euclidean distances (sparse graph)', () => {
    const hk = CITIES['hong-kong'];
    const { byId } = projectCityLandmarks(hk);
    const subset = hk.landmarks.slice(0, 8);

    // Build a sparse but rigid graph (~65% of pairs)
    const obs: DistanceObservation[] = [];
    let order = 1;
    for (let i = 0; i < subset.length; i++) {
      for (let j = i + 1; j < subset.length; j++) {
        if ((i + j) % 3 === 0 && j - i > 2) continue; // omit ~1/3 of pairs
        const d = euclidean2D(byId.get(subset[i].id)!, byId.get(subset[j].id)!);
        obs.push({
          id: `exact-${i}-${j}`,
          landmarkA: subset[i].id,
          landmarkB: subset[j].id,
          estimatedKm: d,
          status: 'answered',
          confidence: 3,
          responseTimeMs: 2000,
          questionOrder: order++,
          timestamp: Date.now(),
        });
      }
    }

    const result = reconstructMentalMap(hk, obs, { restarts: 14, maxIterations: 500 });
    expect(result.converged).toBe(true);
    expect(result.stress1).toBeLessThan(0.01);
    expect(result.procrustes.rmsdKm).toBeLessThan(0.15);
    expect(result.overallScaleFactor).toBeCloseTo(1.0, 2);
  });

  it('strictly preserves global scale bias (NO scaling in Procrustes alignment)', () => {
    const hk = CITIES['hong-kong'];
    const { byId } = projectCityLandmarks(hk);
    const subset = hk.landmarks.slice(0, 6);
    const SCALE = 1.65;

    const obs: DistanceObservation[] = [];
    let order = 1;
    for (let i = 0; i < subset.length; i++) {
      for (let j = i + 1; j < subset.length; j++) {
        const d = euclidean2D(byId.get(subset[i].id)!, byId.get(subset[j].id)!) * SCALE;
        obs.push({
          id: `scaled-${i}-${j}`,
          landmarkA: subset[i].id,
          landmarkB: subset[j].id,
          estimatedKm: d,
          status: 'answered',
          confidence: 2,
          responseTimeMs: 3000,
          questionOrder: order++,
          timestamp: Date.now(),
        });
      }
    }

    const result = reconstructMentalMap(hk, obs, { restarts: 12 });
    // Verify reconstructed pairwise distances match the 1.65x scaled distances, NOT rescaled back to 1.0x!
    for (const edge of result.edgeResiduals) {
      expect(edge.reconstructedKm / edge.trueKm).toBeCloseTo(SCALE, 1);
    }
    expect(result.overallScaleFactor).toBeCloseTo(SCALE, 2);
    expect(result.procrustes.diagnosticScaleRatio).toBeCloseTo(SCALE, 1);
  });

  it('rigid Procrustes preserves all internal pairwise distances exactly', () => {
    const src = [
      { x: 0, y: 0 },
      { x: 3.5, y: 0.4 },
      { x: 1.2, y: 4.1 },
      { x: -2.0, y: 2.3 },
    ];
    const tgt = [
      { x: 10, y: -5 },
      { x: 12, y: -4.5 },
      { x: 11, y: -2 },
      { x: 8.5, y: -3.5 },
    ];
    const res = alignProcrustesRigid(src, tgt);
    for (let i = 0; i < src.length; i++) {
      for (let j = i + 1; j < src.length; j++) {
        expect(euclidean2D(res.aligned[i], res.aligned[j])).toBeCloseTo(
          euclidean2D(src[i], src[j]),
          10,
        );
      }
    }
  });

  it('solves the required Hong Kong non-metric test case without altering user inputs and exposes residuals & triangle violations', () => {
    const hk = CITIES['hong-kong'];
    const result = reconstructMentalMap(hk, HK_NON_METRIC_CASE_OBSERVATIONS, {
      restarts: 20,
      maxIterations: 600,
    });

    // Must observe exactly the 4 landmarks and 6 edges
    expect(result.connectivity.observedLandmarks).toBe(4);
    expect(result.connectivity.observedEdges).toBe(6);
    expect(result.connectivity.isConnected).toBe(true);
    expect(result.converged).toBe(true);

    // Must preserve raw user inputs verbatim (never modified toward real distances)
    const mkCentral = result.edgeResiduals.find(
      (e) =>
        (e.idA === 'central' && e.idB === 'mong-kok') ||
        (e.idA === 'mong-kok' && e.idB === 'central'),
    )!;
    expect(mkCentral.estimatedKm).toBe(7);

    // Non-metric inputs MUST produce strictly positive stress and residuals
    expect(result.rawStress).toBeGreaterThan(0.1);
    expect(result.stress1).toBeGreaterThan(0.02);
    expect(result.rmseFitKm).toBeGreaterThan(0.15);

    // Reconstructed points must still be a valid approximate 2D layout (finite, reasonable error < 1 km RMS)
    expect(result.rmseFitKm).toBeLessThan(1.0);
    for (const lm of result.landmarks) {
      expect(Number.isFinite(lm.mentalPos.x)).toBe(true);
      expect(Number.isFinite(lm.mentalPos.y)).toBe(true);
    }

    // Consistency analysis must detect the exact triangle inequality violations:
    //   1) Mong Kok - TST (2) + TST - Central (4) = 6 < Mong Kok - Central (7)  (excess = 1 km)
    //   2) Mong Kok - TST (2) + TST - Taikoo (5) = 7 < Mong Kok - Taikoo (8)   (excess = 1 km)
    const consistency = analyzeSpatialConsistency(hk, HK_NON_METRIC_CASE_OBSERVATIONS, result);
    expect(consistency.observedTrianglesCount).toBe(4);
    expect(consistency.violatedTriangles.length).toBe(2);
    expect(consistency.violatedTriangles[0].excessKm).toBeCloseTo(1.0, 5);
    expect(consistency.violatedTriangles[1].excessKm).toBeCloseTo(1.0, 5);
    expect(consistency.diagnosis.primaryFactor).toBe('non-euclidean');
  });

  it('disambiguates equal-stress hinge flips on sparse exact graphs without modifying user distances', () => {
    const sh = CITIES['shanghai'];
    const { byId } = projectCityLandmarks(sh);
    // 10 landmarks with only 14 edges (< 2n - 3 = 17, so hinge degrees of freedom exist)
    const ids = sh.landmarks.slice(0, 10).map((l) => l.id);
    const pairs: Array<[number, number]> = [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9],
      [0, 2], [2, 4], [4, 6], [6, 8], [1, 5],
    ];
    const obs: DistanceObservation[] = pairs.map(([a, b], idx) => ({
      id: `sparse-${idx}`,
      landmarkA: ids[a],
      landmarkB: ids[b],
      estimatedKm: euclidean2D(byId.get(ids[a])!, byId.get(ids[b])!),
      status: 'answered',
      confidence: 2,
      responseTimeMs: 2000,
      questionOrder: idx + 1,
      timestamp: idx,
    }));

    const result = reconstructMentalMap(sh, obs, { restarts: 16, maxIterations: 450 });
    expect(result.stress1).toBeLessThan(0.005);
    expect(result.procrustes.rmsdKm).toBeLessThan(0.1);
  });

  it('supports pure-stress, topology-basin, and weak-prior modes while preserving global scale', () => {
    const hk = CITIES['hong-kong'];
    const pure = reconstructMentalMap(hk, HK_NON_METRIC_CASE_OBSERVATIONS, {
      solverMode: 'pure-stress',
      restarts: 16,
    });
    const topo = reconstructMentalMap(hk, HK_NON_METRIC_CASE_OBSERVATIONS, {
      solverMode: 'topology-basin',
      restarts: 16,
    });
    const weak = reconstructMentalMap(hk, HK_NON_METRIC_CASE_OBSERVATIONS, {
      solverMode: 'weak-prior',
      priorAlpha: 0.015,
    });

    expect(pure.solverMode).toBe('pure-stress');
    expect(topo.solverMode).toBe('topology-basin');
    expect(weak.solverMode).toBe('weak-prior');
    expect(topo.stress1).toBeCloseTo(pure.stress1, 3);
    expect(weak.overallScaleFactor).toBeCloseTo(pure.overallScaleFactor, 2);
    expect(weak.stress1).toBeGreaterThan(0.02);
  });

  it('handles disconnected components and flags under-constrained landmarks', () => {
    const hk = CITIES['hong-kong'];
    const obs: DistanceObservation[] = [
      { id: '1', landmarkA: 'central', landmarkB: 'tsim-sha-tsui', estimatedKm: 3, status: 'answered', confidence: 2, responseTimeMs: 2000, questionOrder: 1, timestamp: 1 },
      { id: '2', landmarkA: 'sha-tin', landmarkB: 'tai-po', estimatedKm: 9, status: 'answered', confidence: 2, responseTimeMs: 2000, questionOrder: 2, timestamp: 2 },
    ];

    const result = reconstructMentalMap(hk, obs);
    expect(result.connectivity.isConnected).toBe(false);
    expect(result.connectivity.components.length).toBe(2);
    expect(result.connectivity.isGeometricallySufficient).toBe(false);
    expect(result.connectivity.underConstrainedIds.length).toBe(4);
  });
});
