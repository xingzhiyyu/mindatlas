import { describe, expect, it } from 'vitest';
import {
  ThinPlateSpline2D,
  evaluateJacobianField,
  subdividePoints,
} from '../src/core/tps';

describe('Thin Plate Spline (TPS) map deformation & Jacobian diagnostics', () => {
  it('recovers identity mapping with Jacobian determinant = 1 everywhere', () => {
    const pts = [
      { x: -5, y: -5 },
      { x: 5, y: -5 },
      { x: 5, y: 5 },
      { x: -5, y: 5 },
      { x: 0, y: 0 },
    ];
    const tps = new ThinPlateSpline2D(pts, pts, 1e-6);

    const testPt = { x: 1.7, y: -2.3 };
    const out = tps.transform(testPt);
    expect(out.x).toBeCloseTo(testPt.x, 5);
    expect(out.y).toBeCloseTo(testPt.y, 5);

    const jac = tps.jacobian(testPt);
    expect(jac.det).toBeCloseTo(1.0, 5);
    expect(jac.folded).toBe(false);
    expect(tps.bendingEnergy).toBeCloseTo(0, 6);
  });

  it('recovers exact uniform scaling with Jacobian det = s^2', () => {
    const src = [
      { x: -4, y: -3 },
      { x: 4, y: -3 },
      { x: 4, y: 3 },
      { x: -4, y: 3 },
    ];
    const s = 1.5;
    const tgt = src.map((p) => ({ x: p.x * s, y: p.y * s }));
    const tps = new ThinPlateSpline2D(src, tgt, 1e-6);

    const jac = tps.jacobian({ x: 0.5, y: -0.5 });
    expect(jac.det).toBeCloseTo(s * s, 4);
    expect(jac.areaRatio).toBeCloseTo(s, 4);
    expect(jac.folded).toBe(false);
  });

  it('detects negative Jacobian determinant when control points cross over (map folding)', () => {
    const src = [
      { x: -5, y: -5 },
      { x: 5, y: -5 },
      { x: 5, y: 5 },
      { x: -5, y: 5 },
      { x: -1, y: 0 },
      { x: 1, y: 0 },
    ];
    // Swap the two interior points to force a severe fold!
    const tgt = [
      { x: -5, y: -5 },
      { x: 5, y: -5 },
      { x: 5, y: 5 },
      { x: -5, y: 5 },
      { x: 2.5, y: 0 },
      { x: -2.5, y: 0 },
    ];
    const rawTps = new ThinPlateSpline2D(src, tgt, 1e-5);
    const summary = evaluateJacobianField(rawTps, { minX: -5, maxX: 5, minY: -5, maxY: 5 }, 16, 16);

    expect(summary.hasSevereFolding).toBe(true);
    expect(summary.foldedCellCount).toBeGreaterThan(0);
    expect(summary.minDet).toBeLessThan(0);

    // Analytic Jacobian matches finite-difference numerical derivative
    const p = { x: 0.3, y: 0.4 };
    const eps = 1e-5;
    const fx1 = rawTps.transform({ x: p.x + eps, y: p.y });
    const fx0 = rawTps.transform({ x: p.x - eps, y: p.y });
    const fy1 = rawTps.transform({ x: p.x, y: p.y + eps });
    const fy0 = rawTps.transform({ x: p.x, y: p.y - eps });
    const numJ00 = (fx1.x - fx0.x) / (2 * eps);
    const numJ01 = (fy1.x - fy0.x) / (2 * eps);
    const numJ10 = (fx1.y - fx0.y) / (2 * eps);
    const numJ11 = (fy1.y - fy0.y) / (2 * eps);
    const numDet = numJ00 * numJ11 - numJ01 * numJ10;

    const analytic = rawTps.jacobian(p);
    expect(analytic.det).toBeCloseTo(numDet, 4);
  });

  it('subdivides long segments before deformation', () => {
    const line = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ];
    const sub = subdividePoints(line, 1.0);
    expect(sub.length).toBe(11);
    for (let i = 1; i < sub.length; i++) {
      expect(Math.hypot(sub[i].x - sub[i - 1].x, sub[i].y - sub[i - 1].y)).toBeLessThanOrEqual(1.01);
    }
  });
});
