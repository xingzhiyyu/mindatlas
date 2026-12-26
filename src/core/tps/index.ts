import { Matrix, pseudoInverse } from 'ml-matrix';
import type {
  CityConfig,
  CityVectorMap,
  DeformedMapBundle,
  JacobianCell,
  Point2D,
  ProjectedFeature,
  ProjectedMapLayers,
  ReconstructedLandmark,
  TPSDeformationSummary,
} from '../../types';
import { createLocalProjection, type LocalProjection } from '../projection';

/** Thin Plate Spline radial basis function U(r) = r^2 * ln(r^2), with U(0) = 0 */
function tpsKernel(r2: number): number {
  if (r2 <= 1e-14) return 0;
  return r2 * Math.log(r2);
}

export class ThinPlateSpline2D {
  readonly sources: Point2D[];
  readonly targets: Point2D[];
  readonly lambda: number;
  readonly wx: number[];
  readonly wy: number[];
  readonly ax: [number, number, number]; // [a0, ax, ay]
  readonly ay: [number, number, number]; // [b0, bx, by]
  readonly bendingEnergy: number;

  constructor(sources: Point2D[], targets: Point2D[], lambda = 1e-4) {
    this.sources = sources.map((p) => ({ ...p }));
    this.targets = targets.map((p) => ({ ...p }));
    this.lambda = Math.max(0, lambda);

    const n = sources.length;
    if (n === 0 || n !== targets.length) {
      this.wx = [];
      this.wy = [];
      this.ax = [0, 1, 0];
      this.ay = [0, 0, 1];
      this.bendingEnergy = 0;
      return;
    }

    // With fewer than 3 control points, a 2D affine/TPS plane is under-determined: fall back to mean translation
    if (n < 3) {
      let dx = 0;
      let dy = 0;
      for (let i = 0; i < n; i++) {
        dx += targets[i].x - sources[i].x;
        dy += targets[i].y - sources[i].y;
      }
      dx /= n;
      dy /= n;
      this.wx = new Array(n).fill(0);
      this.wy = new Array(n).fill(0);
      this.ax = [dx, 1, 0];
      this.ay = [dy, 0, 1];
      this.bendingEnergy = 0;
      return;
    }

    // Scale lambda relative to characteristic control-point variance so lambda is unit-consistent
    let meanX = 0;
    let meanY = 0;
    for (let i = 0; i < n; i++) {
      meanX += sources[i].x;
      meanY += sources[i].y;
    }
    meanX /= n;
    meanY /= n;
    let meanR2 = 0;
    for (let i = 0; i < n; i++) {
      meanR2 += (sources[i].x - meanX) ** 2 + (sources[i].y - meanY) ** 2;
    }
    meanR2 = Math.max(1, meanR2 / n);
    const scaledLambda = this.lambda * meanR2;

    // Build (n + 3) x (n + 3) TPS system:
    // [ K + lambda*I   P ] [ w ]   [ v ]
    // [     P^T        0 ] [ a ] = [ 0 ]
    const size = n + 3;
    const L = Matrix.zeros(size, size);
    const K = Matrix.zeros(n, n);

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = sources[i].x - sources[j].x;
        const dy = sources[i].y - sources[j].y;
        const u = tpsKernel(dx * dx + dy * dy);
        K.set(i, j, u);
        K.set(j, i, u);
        L.set(i, j, u);
        L.set(j, i, u);
      }
      L.set(i, i, scaledLambda);

      // P block: [1, x_i, y_i]
      L.set(i, n, 1);
      L.set(i, n + 1, sources[i].x);
      L.set(i, n + 2, sources[i].y);
      L.set(n, i, 1);
      L.set(n + 1, i, sources[i].x);
      L.set(n + 2, i, sources[i].y);
    }

    const rhs = Matrix.zeros(size, 2);
    for (let i = 0; i < n; i++) {
      rhs.set(i, 0, targets[i].x);
      rhs.set(i, 1, targets[i].y);
    }

    // Solve via SVD pseudoinverse for robustness even with near-collinear control points
    const Lpinv = pseudoInverse(L, 1e-10);
    const sol = Lpinv.mmul(rhs);

    this.wx = new Array(n);
    this.wy = new Array(n);
    for (let i = 0; i < n; i++) {
      this.wx[i] = sol.get(i, 0);
      this.wy[i] = sol.get(i, 1);
    }

    this.ax = [sol.get(n, 0), sol.get(n + 1, 0), sol.get(n + 2, 0)];
    this.ay = [sol.get(n, 1), sol.get(n + 1, 1), sol.get(n + 2, 1)];

    // Compute bending energy: w_x^T K w_x + w_y^T K w_y
    let energy = 0;
    for (let i = 0; i < n; i++) {
      let kWx = 0;
      let kWy = 0;
      for (let j = 0; j < n; j++) {
        const kij = K.get(i, j);
        kWx += kij * this.wx[j];
        kWy += kij * this.wy[j];
      }
      energy += this.wx[i] * kWx + this.wy[i] * kWy;
    }
    this.bendingEnergy = Math.max(0, energy);
  }

  transform(pt: Point2D): Point2D {
    let fx = this.ax[0] + this.ax[1] * pt.x + this.ax[2] * pt.y;
    let fy = this.ay[0] + this.ay[1] * pt.x + this.ay[2] * pt.y;

    for (let i = 0; i < this.sources.length; i++) {
      const dx = pt.x - this.sources[i].x;
      const dy = pt.y - this.sources[i].y;
      const u = tpsKernel(dx * dx + dy * dy);
      fx += this.wx[i] * u;
      fy += this.wy[i] * u;
    }

    return { x: fx, y: fy };
  }

  /**
   * Analytic 2x2 Jacobian matrix at (x, y):
   *   J = [ [dfx/dx, dfx/dy], [dfy/dx, dfy/dy] ]
   * Since U(r) = r^2 ln(r^2), dU/dx = 2*dx*(ln(r^2) + 1), dU/dy = 2*dy*(ln(r^2) + 1).
   */
  jacobian(pt: Point2D): {
    j00: number;
    j01: number;
    j10: number;
    j11: number;
    det: number;
    areaRatio: number;
    anisotropy: number;
    folded: boolean;
  } {
    let j00 = this.ax[1];
    let j01 = this.ax[2];
    let j10 = this.ay[1];
    let j11 = this.ay[2];

    for (let i = 0; i < this.sources.length; i++) {
      const dx = pt.x - this.sources[i].x;
      const dy = pt.y - this.sources[i].y;
      const r2 = dx * dx + dy * dy;
      if (r2 > 1e-14) {
        const coeff = 2 * (Math.log(r2) + 1);
        const dux = coeff * dx;
        const duy = coeff * dy;
        j00 += this.wx[i] * dux;
        j01 += this.wx[i] * duy;
        j10 += this.wy[i] * dux;
        j11 += this.wy[i] * duy;
      }
    }

    const det = j00 * j11 - j01 * j10;
    const areaRatio = Math.sqrt(Math.max(Math.abs(det), 1e-8));

    // Singular values of 2x2 Jacobian for anisotropy (sigma_max / sigma_min)
    const frobSq = j00 * j00 + j01 * j01 + j10 * j10 + j11 * j11;
    const disc = Math.sqrt(Math.max(0, frobSq * frobSq - 4 * det * det));
    const sMax = Math.sqrt(Math.max(1e-12, 0.5 * (frobSq + disc)));
    const sMin = Math.sqrt(Math.max(1e-12, 0.5 * (frobSq - disc)));
    const anisotropy = sMin > 1e-5 ? Math.min(25, sMax / sMin) : 25;

    return {
      j00,
      j01,
      j10,
      j11,
      det,
      areaRatio,
      anisotropy,
      folded: det < 0,
    };
  }
}

/**
 * Subdivide long segments of a polyline/polygon before TPS warping so curved
 * coastlines, roads, railways, and borders deform smoothly rather than only at vertices.
 */
export function subdividePoints(points: Point2D[], maxSegmentKm = 0.45): Point2D[] {
  if (points.length < 2) return points.map((p) => ({ ...p }));
  const out: Point2D[] = [{ ...points[0] }];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    if (dist > maxSegmentKm) {
      const steps = Math.min(40, Math.ceil(dist / maxSegmentKm));
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        out.push({
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
        });
      }
    }
    out.push({ ...b });
  }
  return out;
}

export function projectVectorMap(
  vectorMap: CityVectorMap,
  projection: LocalProjection,
  maxSegmentKm = 0.45,
): ProjectedMapLayers {
  const projectLayer = (
    features: CityVectorMap['layers']['roads'],
    segKm: number,
  ): ProjectedFeature[] =>
    features.map((f) => {
      const rawPts = f.coords.map(([lng, lat]) => projection.project(lat, lng));
      return {
        name: f.name,
        kind: f.kind,
        closed: f.closed,
        points: subdividePoints(rawPts, segKm),
        color: f.color,
      };
    });

  return {
    hasOcean: Boolean(vectorMap.hasOcean && (vectorMap.layers.landPolygons?.length ?? 0) > 0),
    boundary: projectLayer(vectorMap.layers.boundary ?? [], maxSegmentKm),
    landPolygons: projectLayer(vectorMap.layers.landPolygons ?? [], maxSegmentKm * 1.1),
    landcover: projectLayer(vectorMap.layers.landcover ?? [], maxSegmentKm * 1.4),
    coastlines: projectLayer(vectorMap.layers.coastlines, maxSegmentKm),
    rivers: projectLayer(vectorMap.layers.rivers, maxSegmentKm),
    waterBodies: projectLayer(vectorMap.layers.waterBodies, maxSegmentKm * 1.2),
    roads: projectLayer(vectorMap.layers.roads, maxSegmentKm),
    railways: projectLayer(vectorMap.layers.railways, maxSegmentKm),
    parks: projectLayer(vectorMap.layers.parks, maxSegmentKm * 1.2),
    districts: projectLayer(vectorMap.layers.districts, maxSegmentKm * 1.4),
  };
}

export function deformMapLayers(
  layers: ProjectedMapLayers,
  tps: ThinPlateSpline2D,
): ProjectedMapLayers {
  const warpLayer = (features: ProjectedFeature[]): ProjectedFeature[] =>
    features.map((f) => ({
      name: f.name,
      kind: f.kind,
      closed: f.closed,
      points: f.points.map((pt) => tps.transform(pt)),
      color: f.color,
    }));

  return {
    hasOcean: layers.hasOcean,
    boundary: warpLayer(layers.boundary),
    landPolygons: warpLayer(layers.landPolygons),
    landcover: warpLayer(layers.landcover),
    coastlines: warpLayer(layers.coastlines),
    rivers: warpLayer(layers.rivers),
    waterBodies: warpLayer(layers.waterBodies),
    roads: warpLayer(layers.roads),
    railways: warpLayer(layers.railways),
    parks: warpLayer(layers.parks),
    districts: warpLayer(layers.districts),
  };
}

export function evaluateJacobianField(
  tps: ThinPlateSpline2D,
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
  gridCols = 26,
  gridRows = 22,
): TPSDeformationSummary {
  const cells: JacobianCell[] = [];
  let foldedCellCount = 0;
  let minDet = Infinity;
  let maxDet = -Infinity;
  const areaRatios: number[] = [];

  for (let r = 0; r < gridRows; r++) {
    const ty = (r + 0.5) / gridRows;
    const y = bounds.minY + ty * (bounds.maxY - bounds.minY);
    for (let c = 0; c < gridCols; c++) {
      const tx = (c + 0.5) / gridCols;
      const x = bounds.minX + tx * (bounds.maxX - bounds.minX);
      const j = tps.jacobian({ x, y });
      if (j.folded) foldedCellCount++;
      if (j.det < minDet) minDet = j.det;
      if (j.det > maxDet) maxDet = j.det;
      areaRatios.push(j.areaRatio);
      cells.push({
        x,
        y,
        det: j.det,
        areaRatio: j.areaRatio,
        anisotropy: j.anisotropy,
        folded: j.folded,
      });
    }
  }

  areaRatios.sort((a, b) => a - b);
  const medianAreaRatio =
    areaRatios.length > 0 ? areaRatios[Math.floor(areaRatios.length / 2)] : 1;
  const foldedFraction = cells.length > 0 ? foldedCellCount / cells.length : 0;

  return {
    lambda: tps.lambda,
    controlPointCount: tps.sources.length,
    bendingEnergy: tps.bendingEnergy,
    gridCols,
    gridRows,
    bounds,
    cells,
    foldedCellCount,
    foldedFraction,
    minDet: Number.isFinite(minDet) ? minDet : 1,
    maxDet: Number.isFinite(maxDet) ? maxDet : 1,
    medianAreaRatio,
    hasSevereFolding: foldedCellCount > 0,
  };
}

/**
 * Compute both raw (lambda ~ 1e-4) and regularized smooth (lambda = 0.65) TPS
 * deformations of a city's real OSM vector map, along with local Jacobian diagnostics.
 */
export function buildDeformedMapBundle(
  city: CityConfig,
  vectorMap: CityVectorMap,
  reconstructedLandmarks: ReconstructedLandmark[],
  options: { rawLambda?: number; smoothLambda?: number; maxSegmentKm?: number } = {},
): DeformedMapBundle {
  const projection = createLocalProjection(city.center.lat, city.center.lng);

  const [s, w, n, e] = vectorMap.bbox?.length === 4 ? vectorMap.bbox : city.bbox;
  const sw = projection.project(s, w);
  const ne = projection.project(n, e);
  const bounds = { minX: sw.x, maxX: ne.x, minY: sw.y, maxY: ne.y };
  const span = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);

  // Adaptive segment subdivision keeps TPS warping fast (<40ms) even on 170km full municipalities
  const maxSegmentKm =
    options.maxSegmentKm ?? (span > 110 ? 1.15 : span > 65 ? 0.78 : 0.5);
  const trueLayers = projectVectorMap(vectorMap, projection, maxSegmentKm);

  const observed = reconstructedLandmarks.filter((l) => l.constraintLevel !== 'unobserved');
  const sources = observed.map((l) => l.truePos);
  const targets = observed.map((l) => l.mentalPos);

  const rawLambda = options.rawLambda ?? 1e-4;
  const smoothLambda = options.smoothLambda ?? 0.15;

  const rawTps = new ThinPlateSpline2D(sources, targets, rawLambda);
  const smoothTps = new ThinPlateSpline2D(sources, targets, smoothLambda);

  // Build D'Arcy Thompson transformation grid (subdivided regular km mesh across full municipality)
  const gridStepKm = span > 125 ? 15 : span > 80 ? 10 : span > 50 ? 6 : span > 32 ? 4 : 2.5;
  const trueGridLines: Point2D[][] = [];
  const xStart = Math.floor(bounds.minX / gridStepKm) * gridStepKm;
  const xEnd = Math.ceil(bounds.maxX / gridStepKm) * gridStepKm;
  const yStart = Math.floor(bounds.minY / gridStepKm) * gridStepKm;
  const yEnd = Math.ceil(bounds.maxY / gridStepKm) * gridStepKm;
  const samples = 48;

  for (let gx = xStart; gx <= xEnd + 1e-6; gx += gridStepKm) {
    const line: Point2D[] = [];
    for (let k = 0; k <= samples; k++) {
      const y = yStart + ((yEnd - yStart) * k) / samples;
      line.push({ x: gx, y });
    }
    trueGridLines.push(line);
  }
  for (let gy = yStart; gy <= yEnd + 1e-6; gy += gridStepKm) {
    const line: Point2D[] = [];
    for (let k = 0; k <= samples; k++) {
      const x = xStart + ((xEnd - xStart) * k) / samples;
      line.push({ x, y: gy });
    }
    trueGridLines.push(line);
  }

  const rawDeformedGridLines = trueGridLines.map((line) => line.map((pt) => rawTps.transform(pt)));
  const smoothDeformedGridLines = trueGridLines.map((line) => line.map((pt) => smoothTps.transform(pt)));

  const rawDeformedLayers = deformMapLayers(trueLayers, rawTps);
  const smoothDeformedLayers = deformMapLayers(trueLayers, smoothTps);

  // Use real closed administrative boundary polygon(s) when present; fall back to subdivided bbox rectangle
  let trueBoundary: Point2D[][];
  let rawDeformedBoundary: Point2D[][];
  let smoothDeformedBoundary: Point2D[][];
  if (trueLayers.boundary.length > 0) {
    trueBoundary = trueLayers.boundary.map((f) => f.points);
    rawDeformedBoundary = rawDeformedLayers.boundary.map((f) => f.points);
    smoothDeformedBoundary = smoothDeformedLayers.boundary.map((f) => f.points);
  } else {
    const bSteps = 40;
    const rect: Point2D[] = [];
    for (let k = 0; k < bSteps; k++) {
      rect.push({ x: bounds.minX + ((bounds.maxX - bounds.minX) * k) / bSteps, y: bounds.minY });
    }
    for (let k = 0; k < bSteps; k++) {
      rect.push({ x: bounds.maxX, y: bounds.minY + ((bounds.maxY - bounds.minY) * k) / bSteps });
    }
    for (let k = 0; k < bSteps; k++) {
      rect.push({ x: bounds.maxX - ((bounds.maxX - bounds.minX) * k) / bSteps, y: bounds.maxY });
    }
    for (let k = 0; k <= bSteps; k++) {
      rect.push({ x: bounds.minX, y: bounds.maxY - ((bounds.maxY - bounds.minY) * k) / bSteps });
    }
    trueBoundary = [rect];
    rawDeformedBoundary = [rect.map((pt) => rawTps.transform(pt))];
    smoothDeformedBoundary = [rect.map((pt) => smoothTps.transform(pt))];
  }

  // Transform every landmark through the exact same TPS field as the vector coastlines/roads
  // so landmarks stay strictly anchored to their deformed geography (never detaching across water).
  const rawLandmarkPositions: Record<string, Point2D> = {};
  const smoothLandmarkPositions: Record<string, Point2D> = {};
  for (const lm of reconstructedLandmarks) {
    rawLandmarkPositions[lm.id] = rawTps.transform(lm.truePos);
    smoothLandmarkPositions[lm.id] = smoothTps.transform(lm.truePos);
  }

  // Evaluate Jacobian diagnostics over the landmark-supported urban core (with margin)
  // rather than unmeasured mountain/outer counties 80km away from all control points.
  let cMinX = Infinity;
  let cMaxX = -Infinity;
  let cMinY = Infinity;
  let cMaxY = -Infinity;
  for (const lm of reconstructedLandmarks) {
    if (lm.truePos.x < cMinX) cMinX = lm.truePos.x;
    if (lm.truePos.x > cMaxX) cMaxX = lm.truePos.x;
    if (lm.truePos.y < cMinY) cMinY = lm.truePos.y;
    if (lm.truePos.y > cMaxY) cMaxY = lm.truePos.y;
  }
  const corePadX = Number.isFinite(cMinX) ? Math.max(2.5, (cMaxX - cMinX) * 0.25) : 0;
  const corePadY = Number.isFinite(cMinY) ? Math.max(2.5, (cMaxY - cMinY) * 0.25) : 0;
  const jacBounds = Number.isFinite(cMinX)
    ? {
        minX: Math.max(bounds.minX, cMinX - corePadX),
        maxX: Math.min(bounds.maxX, cMaxX + corePadX),
        minY: Math.max(bounds.minY, cMinY - corePadY),
        maxY: Math.min(bounds.maxY, cMaxY + corePadY),
      }
    : bounds;

  const rawSummary = evaluateJacobianField(rawTps, jacBounds);
  const smoothSummary = evaluateJacobianField(smoothTps, jacBounds);

  return {
    trueLayers,
    rawDeformedLayers,
    smoothDeformedLayers,
    trueBoundary,
    rawDeformedBoundary,
    smoothDeformedBoundary,
    trueGridLines,
    rawDeformedGridLines,
    smoothDeformedGridLines,
    rawLandmarkPositions,
    smoothLandmarkPositions,
    rawSummary,
    smoothSummary,
  };
}
