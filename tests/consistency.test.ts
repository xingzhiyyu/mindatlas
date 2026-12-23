import { describe, expect, it } from 'vitest';
import { analyzeSpatialConsistency, cayleyMengerDet4 } from '../src/core/consistency';
import { euclidean2D, projectCityLandmarks } from '../src/core/projection';
import { reconstructMentalMap } from '../src/core/reconstruction';
import { generateCognitiveReport } from '../src/core/report';
import { HK_NON_METRIC_CASE_OBSERVATIONS } from '../src/data/caseStudies';
import { CITIES } from '../src/data/cities';
import type { DistanceObservation } from '../src/types';

describe('Spatial consistency, embeddability, and cognitive report guards', () => {
  it('computes zero Cayley-Menger determinant for coplanar 2D points and non-zero for a regular tetrahedron', () => {
    // Unit square in 2D: sides 1, diagonals sqrt(2)
    const detSquare = cayleyMengerDet4(1, Math.SQRT2, 1, 1, Math.SQRT2, 1);
    expect(Math.abs(detSquare)).toBeLessThan(1e-9);

    // Regular tetrahedron in 3D: all 6 edges = 1 => det(CM_4) = 288 * V^2 = 288 * (1/72) = 4
    const detTet = cayleyMengerDet4(1, 1, 1, 1, 1, 1);
    expect(detTet).toBeCloseTo(4, 6);
  });

  it('distinguishes under-constrained sparse graphs from non-Euclidean geometry', () => {
    const hk = CITIES['hong-kong'];
    const { byId } = projectCityLandmarks(hk);
    // Only 3 edges forming a chain (tree) across 4 nodes -> severely under-constrained, 0 triangles
    const ids = ['central', 'tsim-sha-tsui', 'mong-kok', 'sha-tin'];
    const obs: DistanceObservation[] = [0, 1, 2].map((idx) => ({
      id: `chain-${idx}`,
      landmarkA: ids[idx],
      landmarkB: ids[idx + 1],
      estimatedKm: euclidean2D(byId.get(ids[idx])!, byId.get(ids[idx + 1])!),
      status: 'answered',
      confidence: 2,
      responseTimeMs: 2000,
      questionOrder: idx + 1,
      timestamp: idx,
    }));

    const rec = reconstructMentalMap(hk, obs);
    const cons = analyzeSpatialConsistency(hk, obs, rec);
    expect(cons.observedTrianglesCount).toBe(0);
    expect(cons.violatedTriangles.length).toBe(0);
    expect(cons.diagnosis.primaryFactor).toBe('under-constrained');

    // Cognitive report must refuse to make confident claims with only 3 edges
    const report = generateCognitiveReport(hk, rec, cons, null);
    expect(report.hasEnoughData).toBe(false);
    expect(report.insights.some((i) => i.kind === 'insufficient')).toBe(true);
  });

  it('generates barrier insight on Hong Kong non-metric case study (cross-harbour overestimation)', () => {
    const hk = CITIES['hong-kong'];
    const rec = reconstructMentalMap(hk, HK_NON_METRIC_CASE_OBSERVATIONS);
    const cons = analyzeSpatialConsistency(hk, HK_NON_METRIC_CASE_OBSERVATIONS, rec);
    const report = generateCognitiveReport(hk, rec, cons, null);

    expect(report.hasEnoughData).toBe(true);
    // 4 cross-harbour pairs in HK case: MK-Central (7 vs 4.3), TST-Central (4 vs 2.36), MK-Taikoo (8 vs 6.18), TST-Taikoo (5 vs 4.82)
    expect(report.barrierEffect.sufficient).toBe(true);
    expect(report.barrierEffect.pairCount).toBe(4);
    expect(report.barrierEffect.pctDiff).toBeGreaterThan(25);
    expect(report.insights.some((i) => i.kind === 'barrier')).toBe(true);
    expect(report.insights.some((i) => i.kind === 'consistency')).toBe(true);
  });
});
