import { EigenvalueDecomposition, Matrix, pseudoInverse } from 'ml-matrix';
import type {
  CityConfig,
  DistanceObservation,
  DistancePairEdge,
  EdgeResidual,
  Point2D,
  ReconstructedLandmark,
  ReconstructionResult,
  SolverMode,
} from '../../types';
import {
  analyzeConnectivity,
  buildDistanceMatrix,
  classifyZonePair,
  isCrossBarrierPair,
} from '../matrix';
import { alignProcrustesRigid } from '../procrustes';
import { euclidean2D, projectCityLandmarks } from '../projection';

export interface ReconstructionOptions {
  /** Number of independent multi-start initializations */
  restarts?: number;
  /** Maximum SMACOF iterations per start */
  maxIterations?: number;
  /** Relative stress improvement tolerance for convergence */
  tolerance?: number;
  /** Optional confidence weighting */
  weightByConfidence?: boolean;
  /** Deterministic RNG seed */
  seed?: number;
  /**
   * Solver mode:
   * - 'pure-stress': strictly picks global minimum distance stress (equal-stress tie-break only)
   * - 'topology-basin': picks among pure alpha=0 SMACOF local minima favoring unfolded topology (zero prior bias)
   * - 'weak-prior': adds small scale-matched orientation regularizer alpha * ||p_i - s * p_true_i||^2
   */
  solverMode?: SolverMode;
  /** Regularization strength when solverMode === 'weak-prior' (default 0.015) */
  priorAlpha?: number;
}

/** Simple deterministic Mulberry32 PRNG */
function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussianRng(rng: () => number): number {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

interface SubEdge {
  u: number;
  v: number;
  d: number;
  w: number;
}

function computeRawStress(coords: Point2D[], edges: SubEdge[]): number {
  let stress = 0;
  for (let e = 0; e < edges.length; e++) {
    const { u, v, d, w } = edges[e];
    const dist = Math.hypot(coords[u].x - coords[v].x, coords[u].y - coords[v].y);
    const diff = dist - d;
    stress += w * diff * diff;
  }
  return stress;
}

/**
 * Classical MDS initialization using shortest-path graph distances on observed edges.
 * Used purely as one starting point; optimization never uses imputed distances.
 */
function classicalMdsInit(n: number, edges: SubEdge[], rng: () => number): Point2D[] {
  const INF = 1e9;
  const D: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j): number => (i === j ? 0 : INF)),
  );
  let meanD = 0;
  for (const e of edges) {
    D[e.u][e.v] = Math.min(D[e.u][e.v], e.d);
    D[e.v][e.u] = Math.min(D[e.v][e.u], e.d);
    meanD += e.d;
  }
  meanD = edges.length > 0 ? meanD / edges.length : 5;

  // Floyd-Warshall
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      const dik = D[i][k];
      if (dik >= INF) continue;
      for (let j = 0; j < n; j++) {
        const nd = dik + D[k][j];
        if (nd < D[i][j]) D[i][j] = nd;
      }
    }
  }

  // Replace disconnected pairs with 1.5 * max finite distance
  let maxFinite = meanD;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (D[i][j] < INF && D[i][j] > maxFinite) maxFinite = D[i][j];
    }
  }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (D[i][j] >= INF) D[i][j] = maxFinite * 1.4;
    }
  }

  // Double-centered squared distance matrix B = -0.5 * J * D^2 * J
  const D2 = Matrix.zeros(n, n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      D2.set(i, j, D[i][j] * D[i][j]);
    }
  }
  const rowMean = new Array<number>(n).fill(0);
  let grandMean = 0;
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < n; j++) s += D2.get(i, j);
    rowMean[i] = s / n;
    grandMean += s;
  }
  grandMean /= n * n;

  const B = Matrix.zeros(n, n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      B.set(i, j, -0.5 * (D2.get(i, j) - rowMean[i] - rowMean[j] + grandMean));
    }
  }

  try {
    const evd = new EigenvalueDecomposition(B, { assumeSymmetric: true });
    const vals = evd.realEigenvalues;
    const vecs = evd.eigenvectorMatrix;

    const order = vals
      .map((val, idx) => ({ val, idx }))
      .sort((a, b) => b.val - a.val);

    const l1 = Math.max(0, order[0]?.val ?? 0);
    const l2 = Math.max(0, order[1]?.val ?? 0);
    const i1 = order[0]?.idx ?? 0;
    const i2 = order[1]?.idx ?? 1;

    const pts: Point2D[] = [];
    for (let i = 0; i < n; i++) {
      pts.push({
        x: Math.sqrt(l1) * vecs.get(i, i1) + gaussianRng(rng) * 1e-3,
        y: Math.sqrt(l2) * vecs.get(i, i2) + gaussianRng(rng) * 1e-3,
      });
    }
    return pts;
  } catch {
    return randomInit(n, meanD, rng);
  }
}

function randomInit(n: number, scale: number, rng: () => number): Point2D[] {
  const s = Math.max(1, scale * 0.6);
  return Array.from({ length: n }, () => ({
    x: gaussianRng(rng) * s,
    y: gaussianRng(rng) * s,
  }));
}

/**
 * Single SMACOF + Armijo gradient polish run on the weighted incomplete distance graph.
 */
function solveSmacofRun(
  n: number,
  edges: SubEdge[],
  vPinv: Matrix,
  init: Point2D[],
  maxIterations: number,
  tolerance: number,
): { coords: Point2D[]; stress: number; iterations: number; converged: boolean } {
  let coords = init.map((p) => ({ ...p }));
  let prevStress = computeRawStress(coords, edges);
  let converged = false;
  let iter = 0;

  // Reuse flat buffers for speed
  const bx = new Float64Array(n);
  const by = new Float64Array(n);

  for (iter = 1; iter <= maxIterations; iter++) {
    bx.fill(0);
    by.fill(0);

    // Compute B(Z) * Z directly without allocating an n x n matrix per iteration
    for (let e = 0; e < edges.length; e++) {
      const { u, v, d, w } = edges[e];
      const dx = coords[u].x - coords[v].x;
      const dy = coords[u].y - coords[v].y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1e-10) {
        const factor = (w * d) / dist;
        bx[u] += factor * dx;
        by[u] += factor * dy;
        bx[v] -= factor * dx;
        by[v] -= factor * dy;
      }
    }

    // Guttman update: X_new = V^+ * (B(Z) * Z)
    const next: Point2D[] = new Array(n);
    for (let i = 0; i < n; i++) {
      let nx = 0;
      let ny = 0;
      for (let j = 0; j < n; j++) {
        const vij = vPinv.get(i, j);
        nx += vij * bx[j];
        ny += vij * by[j];
      }
      next[i] = { x: nx, y: ny };
    }

    coords = next;
    const stress = computeRawStress(coords, edges);
    const relImprove = (prevStress - stress) / Math.max(prevStress, 1e-12);
    prevStress = stress;

    if (Math.abs(relImprove) < tolerance && iter >= 10) {
      converged = true;
      break;
    }
  }

  // Light Armijo backtracking gradient polish for tight local stationarity
  const gx = new Float64Array(n);
  const gy = new Float64Array(n);
  for (let step = 0; step < 30; step++) {
    gx.fill(0);
    gy.fill(0);
    for (let e = 0; e < edges.length; e++) {
      const { u, v, d, w } = edges[e];
      const dx = coords[u].x - coords[v].x;
      const dy = coords[u].y - coords[v].y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1e-10) {
        const coeff = (2 * w * (dist - d)) / dist;
        gx[u] += coeff * dx;
        gy[u] += coeff * dy;
        gx[v] -= coeff * dx;
        gy[v] -= coeff * dy;
      }
    }
    let gNormSq = 0;
    for (let i = 0; i < n; i++) gNormSq += gx[i] * gx[i] + gy[i] * gy[i];
    if (gNormSq < 1e-12) {
      converged = true;
      break;
    }

    let alpha = 0.05;
    let accepted = false;
    for (let ls = 0; ls < 12; ls++) {
      const cand: Point2D[] = new Array(n);
      for (let i = 0; i < n; i++) {
        cand[i] = {
          x: coords[i].x - alpha * gx[i],
          y: coords[i].y - alpha * gy[i],
        };
      }
      const candStress = computeRawStress(cand, edges);
      if (candStress < prevStress - 1e-4 * alpha * gNormSq) {
        coords = cand;
        const rel = (prevStress - candStress) / Math.max(prevStress, 1e-12);
        prevStress = candStress;
        accepted = true;
        if (rel < tolerance * 0.1) converged = true;
        break;
      }
      alpha *= 0.5;
    }
    if (!accepted) break;
  }

  return { coords, stress: prevStress, iterations: iter, converged };
}

/**
 * Armijo gradient optimization with a weak scale-matched positional prior:
 *   J(P) = sum w_ij (||p_i - p_j|| - d_ij)^2 + alpha * sum ||p_i - target_i||^2
 * Always returns pure distance stress separately so distance residuals are never hidden.
 */
function solveWeakPriorRun(
  n: number,
  edges: SubEdge[],
  init: Point2D[],
  priorTargets: Point2D[],
  alpha: number,
  maxIterations: number,
  tolerance: number,
): { coords: Point2D[]; stress: number; iterations: number; converged: boolean } {
  let coords = init.map((p) => ({ ...p }));
  const computeTotal = (pts: Point2D[]) => {
    const stress = computeRawStress(pts, edges);
    let reg = 0;
    for (let i = 0; i < n; i++) {
      const dx = pts[i].x - priorTargets[i].x;
      const dy = pts[i].y - priorTargets[i].y;
      reg += dx * dx + dy * dy;
    }
    return { total: stress + alpha * reg, stress };
  };

  let cur = computeTotal(coords);
  let converged = false;
  let iter = 0;
  const gx = new Float64Array(n);
  const gy = new Float64Array(n);

  for (iter = 1; iter <= maxIterations * 2; iter++) {
    gx.fill(0);
    gy.fill(0);
    for (let e = 0; e < edges.length; e++) {
      const { u, v, d, w } = edges[e];
      const dx = coords[u].x - coords[v].x;
      const dy = coords[u].y - coords[v].y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1e-10) {
        const coeff = (2 * w * (dist - d)) / dist;
        gx[u] += coeff * dx;
        gy[u] += coeff * dy;
        gx[v] -= coeff * dx;
        gy[v] -= coeff * dy;
      }
    }
    for (let i = 0; i < n; i++) {
      gx[i] += 2 * alpha * (coords[i].x - priorTargets[i].x);
      gy[i] += 2 * alpha * (coords[i].y - priorTargets[i].y);
    }

    let gNormSq = 0;
    for (let i = 0; i < n; i++) gNormSq += gx[i] * gx[i] + gy[i] * gy[i];
    if (gNormSq < 1e-10) {
      converged = true;
      break;
    }

    let step = 0.04;
    let accepted = false;
    for (let ls = 0; ls < 12; ls++) {
      const cand: Point2D[] = new Array(n);
      for (let i = 0; i < n; i++) {
        cand[i] = { x: coords[i].x - step * gx[i], y: coords[i].y - step * gy[i] };
      }
      const nextVal = computeTotal(cand);
      if (nextVal.total < cur.total - 1e-4 * step * gNormSq) {
        const rel = (cur.total - nextVal.total) / Math.max(cur.total, 1e-12);
        coords = cand;
        cur = nextVal;
        accepted = true;
        if (rel < tolerance && iter >= 20) converged = true;
        break;
      }
      step *= 0.5;
    }
    if (!accepted || converged) break;
  }

  return { coords, stress: cur.stress, iterations: iter, converged };
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Reconstruct 2D mental coordinates from sparse, possibly non-metric user distance estimates.
 *
 * Objective: L = sum_{(i,j) in E} w_{ij} (||p_i - p_j||_2 - d_{ij})^2
 *
 * Uses multi-start weighted SMACOF + Armijo polish, followed by rigid orthogonal Procrustes
 * alignment (NO scaling) to preserve city-wide scale perception bias.
 */
export function reconstructMentalMap(
  city: CityConfig,
  observations: DistanceObservation[],
  options: ReconstructionOptions = {},
): ReconstructionResult {
  const restarts = options.restarts ?? 16;
  const maxIterations = options.maxIterations ?? 450;
  const tolerance = options.tolerance ?? 1e-7;
  const seed = options.seed ?? 20260417;
  const solverMode: SolverMode = options.solverMode ?? 'topology-basin';
  const priorAlpha = options.priorAlpha ?? 0.015;

  const { byId } = projectCityLandmarks(city);
  const matrix = buildDistanceMatrix(city, observations, {
    weightByConfidence: options.weightByConfidence,
  });
  const connectivity = analyzeConnectivity(matrix.landmarkIds, matrix.edges);

  // Determine observed landmark subset (degree >= 1)
  const degreeById = new Map<string, number>();
  for (const id of matrix.landmarkIds) degreeById.set(id, 0);
  for (const e of matrix.edges) {
    degreeById.set(e.idA, (degreeById.get(e.idA) ?? 0) + 1);
    degreeById.set(e.idB, (degreeById.get(e.idB) ?? 0) + 1);
  }

  const observedIds = matrix.landmarkIds.filter((id) => (degreeById.get(id) ?? 0) > 0);
  const obsIdxMap = new Map<string, number>();
  observedIds.forEach((id, idx) => obsIdxMap.set(id, idx));

  const m = observedIds.length;
  const subEdges: SubEdge[] = matrix.edges.map((e) => ({
    u: obsIdxMap.get(e.idA)!,
    v: obsIdxMap.get(e.idB)!,
    d: e.estimatedKm,
    w: e.weight,
  }));

  // Handle trivial case (< 2 observed landmarks)
  if (m < 2 || subEdges.length === 0) {
    const landmarks: ReconstructedLandmark[] = city.landmarks.map((lm) => {
      const p = byId.get(lm.id)!;
      return {
        id: lm.id,
        truePos: { x: p.x, y: p.y },
        mentalPos: { x: p.x, y: p.y },
        displacement: { x: 0, y: 0 },
        displacementKm: 0,
        uncertaintyKm: Infinity,
        degree: 0,
        constraintLevel: 'unobserved',
      };
    });
    return {
      cityId: city.id,
      solverMode,
      landmarks,
      edgeResiduals: [],
      connectivity,
      rawStress: 0,
      stress1: 0,
      rmseFitKm: 0,
      converged: true,
      iterations: 0,
      restarts: 0,
      multiStartStressSpread: 0,
      procrustes: {
        aligned: [],
        rotationMatrix: [
          [1, 0],
          [0, 1],
        ],
        translation: { x: 0, y: 0 },
        wasReflected: false,
        diagnosticScaleRatio: 1,
        rmsdKm: 0,
      },
      overallScaleFactor: 1,
      meanAbsErrorKm: 0,
      meanSignedErrorKm: 0,
      medianRelativeError: 0,
    };
  }

  // Build weighted Laplacian V for observed subset and compute Moore-Penrose pseudoinverse V^+
  const V = Matrix.zeros(m, m);
  let meanDist = 0;
  let weightedDistSqSum = 0;
  let totalWeight = 0;

  for (const e of subEdges) {
    V.set(e.u, e.v, V.get(e.u, e.v) - e.w);
    V.set(e.v, e.u, V.get(e.v, e.u) - e.w);
    V.set(e.u, e.u, V.get(e.u, e.u) + e.w);
    V.set(e.v, e.v, V.get(e.v, e.v) + e.w);
    meanDist += e.d;
    weightedDistSqSum += e.w * e.d * e.d;
    totalWeight += e.w;
  }
  meanDist /= subEdges.length;

  const vPinv = pseudoInverse(V, 1e-10);
  const rng = createRng(seed);

  const trueObsPts: Point2D[] = observedIds.map((id) => {
    const p = byId.get(id)!;
    return { x: p.x, y: p.y };
  });

  // Compute scale-matched physical orientation purely as ONE multi-start seed (never alters d_ij or objective L)
  const trueScaleRatios = matrix.edges
    .filter((e) => e.trueKm > 0.1)
    .map((e) => e.estimatedKm / e.trueKm);
  const initScale = trueScaleRatios.length > 0 ? median(trueScaleRatios) : 1;
  const topoWarmInit: Point2D[] = trueObsPts.map((p) => ({
    x: p.x * initScale,
    y: p.y * initScale,
  }));

  // Run multi-start SMACOF:
  //   r=0: Classical MDS on shortest-path graph distances
  //   r=1: Scale-matched physical orientation (disambiguates equal-stress hinge flips in sparse graphs)
  //   r>=2: Independent random Gaussian initializations
  const runs: Array<{
    coords: Point2D[];
    stress: number;
    iterations: number;
    converged: boolean;
    aligned: Point2D[];
    procrustes: ReturnType<typeof alignProcrustesRigid>;
  }> = [];

  const alignToTrue = (rawCoords: Point2D[]) => {
    if (connectivity.components.length <= 1) {
      const res = alignProcrustesRigid(rawCoords, trueObsPts);
      return { aligned: res.aligned, procrustes: res };
    }
    const out = new Array<Point2D>(m);
    let mainProc = alignProcrustesRigid(rawCoords, trueObsPts);
    for (let c = 0; c < connectivity.components.length; c++) {
      const compIds = connectivity.components[c];
      const idxs = compIds.map((id) => obsIdxMap.get(id)!);
      const src = idxs.map((idx) => rawCoords[idx]);
      const tgt = idxs.map((idx) => trueObsPts[idx]);
      const res = alignProcrustesRigid(src, tgt);
      if (c === 0) mainProc = res;
      idxs.forEach((idx, k) => {
        out[idx] = res.aligned[k];
      });
    }
    return { aligned: out, procrustes: mainProc };
  };

  for (let r = 0; r < restarts; r++) {
    const init =
      r === 0
        ? classicalMdsInit(m, subEdges, rng)
        : r === 1
          ? topoWarmInit
          : randomInit(m, meanDist, rng);
    const solved = solveSmacofRun(m, subEdges, vPinv, init, maxIterations, tolerance);
    const { aligned, procrustes } = alignToTrue(solved.coords);
    runs.push({ ...solved, aligned, procrustes });
  }

  runs.sort((a, b) => a.stress - b.stress);
  const minStress = runs[0].stress;
  const medianStress = median(runs.map((r) => r.stress));
  const multiStartStressSpread = Math.max(0, medianStress - minStress);

  let best = runs[0];
  if (solverMode === 'pure-stress') {
    // Strictly minimize stress; only break ties among equal-stress solutions (hinge flips)
    const stressTieTolerance = Math.max(minStress * 0.02, 0.005 * subEdges.length);
    const tiedOptimal = runs.filter((r) => r.stress <= minStress + stressTieTolerance);
    tiedOptimal.sort((a, b) => a.procrustes.rmsdKm - b.procrustes.rmsdKm);
    best = tiedOptimal[0];
  } else if (solverMode === 'topology-basin') {
    // Every candidate is an exact alpha=0 SMACOF local minimum (zero residual prior bias!).
    // Prefer an unfolded local minimum over a slightly lower-stress flipped-hinge basin.
    const scored = [...runs].sort((a, b) => {
      const scoreA = a.stress + 0.025 * m * a.procrustes.rmsdKm * a.procrustes.rmsdKm;
      const scoreB = b.stress + 0.025 * m * b.procrustes.rmsdKm * b.procrustes.rmsdKm;
      return scoreA - scoreB;
    });
    best = scored[0];
  } else {
    // 'weak-prior': optimize L(P) + alpha * sum ||p_i - s * p_true_i||^2 preserving user scale s
    const solved = solveWeakPriorRun(
      m,
      subEdges,
      topoWarmInit,
      topoWarmInit,
      priorAlpha,
      maxIterations,
      tolerance,
    );
    const { aligned, procrustes } = alignToTrue(solved.coords);
    best = { ...solved, aligned, procrustes };
  }

  const alignedObs = best.aligned;
  const mainProcrustes = best.procrustes;

  // Estimate per-landmark geometric uncertainty across near-optimal restarts (including flipped basins
  // so under-constrained hinge nodes honestly show elevated uncertainty!)
  const stressThreshold = best.stress * 1.15 + 1e-4;
  const nearOptimalRuns = runs.filter((r) => r.stress <= stressThreshold).slice(0, 8);
  const alignedRestarts: Point2D[][] = nearOptimalRuns.map((run) => {
    if (connectivity.components.length <= 1) {
      return alignProcrustesRigid(run.coords, alignedObs).aligned;
    }
    const out = new Array<Point2D>(m);
    for (const compIds of connectivity.components) {
      const idxs = compIds.map((id) => obsIdxMap.get(id)!);
      const src = idxs.map((idx) => run.coords[idx]);
      const tgt = idxs.map((idx) => alignedObs[idx]);
      const res = alignProcrustesRigid(src, tgt);
      idxs.forEach((idx, k) => {
        out[idx] = res.aligned[k];
      });
    }
    return out;
  });

  const bridgeEndpoints = new Set<string>();
  for (const [u, v] of connectivity.bridges) {
    bridgeEndpoints.add(u);
    bridgeEndpoints.add(v);
  }

  const posById = new Map<string, Point2D>();
  const uncertaintyById = new Map<string, number>();

  for (let i = 0; i < m; i++) {
    const id = observedIds[i];
    posById.set(id, alignedObs[i]);

    // Multi-start positional spread
    let varSum = 0;
    if (alignedRestarts.length > 1) {
      let mx = 0;
      let my = 0;
      for (const r of alignedRestarts) {
        mx += r[i].x;
        my += r[i].y;
      }
      mx /= alignedRestarts.length;
      my /= alignedRestarts.length;
      for (const r of alignedRestarts) {
        varSum += (r[i].x - mx) ** 2 + (r[i].y - my) ** 2;
      }
      varSum /= alignedRestarts.length;
    }
    const multiStartStd = Math.sqrt(varSum);

    // Local edge residual RMS around landmark i
    const incident = matrix.edges.filter((e) => e.idA === id || e.idB === id);
    let localResSq = 0;
    for (const e of incident) {
      const u = obsIdxMap.get(e.idA)!;
      const v = obsIdxMap.get(e.idB)!;
      const recD = euclidean2D(alignedObs[u], alignedObs[v]);
      localResSq += (recD - e.estimatedKm) ** 2;
    }
    const localRms = incident.length > 0 ? Math.sqrt(localResSq / incident.length) : 0;

    // Structural constraint penalty for low degree / bridge
    const deg = degreeById.get(id) ?? 0;
    let structuralPenalty = 0;
    if (deg === 1) structuralPenalty = meanDist * 0.45;
    else if (deg === 2) structuralPenalty = meanDist * 0.18;
    else if (bridgeEndpoints.has(id)) structuralPenalty = meanDist * 0.22;

    uncertaintyById.set(
      id,
      Math.sqrt(multiStartStd * multiStartStd + localRms * localRms * 0.5) + structuralPenalty,
    );
  }

  // Assemble landmark results
  const landmarks: ReconstructedLandmark[] = city.landmarks.map((lm) => {
    const trueP = byId.get(lm.id)!;
    const truePos = { x: trueP.x, y: trueP.y };
    const deg = degreeById.get(lm.id) ?? 0;
    if (deg === 0) {
      return {
        id: lm.id,
        truePos,
        mentalPos: truePos,
        displacement: { x: 0, y: 0 },
        displacementKm: 0,
        uncertaintyKm: Infinity,
        degree: 0,
        constraintLevel: 'unobserved',
      };
    }

    const mentalPos = posById.get(lm.id)!;
    const displacement = {
      x: mentalPos.x - truePos.x,
      y: mentalPos.y - truePos.y,
    };
    const constraintLevel: ReconstructedLandmark['constraintLevel'] =
      deg < 2 || bridgeEndpoints.has(lm.id)
        ? 'under-constrained'
        : deg === 2
          ? 'weakly-constrained'
          : 'well-constrained';

    return {
      id: lm.id,
      truePos,
      mentalPos,
      displacement,
      displacementKm: Math.hypot(displacement.x, displacement.y),
      uncertaintyKm: uncertaintyById.get(lm.id) ?? 0,
      degree: deg,
      constraintLevel,
    };
  });

  // Compute per-edge residuals and summary error metrics
  const edgeResiduals: EdgeResidual[] = matrix.edges.map((e) => {
    const pA = posById.get(e.idA)!;
    const pB = posById.get(e.idB)!;
    const reconstructedKm = euclidean2D(pA, pB);
    const mdsResidualKm = reconstructedKm - e.estimatedKm;
    const perceptionErrorKm = e.estimatedKm - e.trueKm;
    const relativeError = e.trueKm > 1e-6 ? perceptionErrorKm / e.trueKm : 0;

    return {
      idA: e.idA,
      idB: e.idB,
      estimatedKm: e.estimatedKm,
      reconstructedKm,
      trueKm: e.trueKm,
      mdsResidualKm,
      perceptionErrorKm,
      relativeError,
      isCrossBarrier: isCrossBarrierPair(city, e.idA, e.idB),
      zonePair: classifyZonePair(city, e.idA, e.idB),
    };
  });

  const stress1 =
    weightedDistSqSum > 1e-12 ? Math.sqrt(best.stress / weightedDistSqSum) : 0;
  const rmseFitKm = totalWeight > 0 ? Math.sqrt(best.stress / totalWeight) : 0;

  const ratios = edgeResiduals
    .filter((r) => r.trueKm > 0.1)
    .map((r) => r.estimatedKm / r.trueKm);
  const overallScaleFactor = ratios.length > 0 ? median(ratios) : 1;

  const meanAbsErrorKm =
    edgeResiduals.reduce((acc, r) => acc + Math.abs(r.perceptionErrorKm), 0) /
    Math.max(1, edgeResiduals.length);
  const meanSignedErrorKm =
    edgeResiduals.reduce((acc, r) => acc + r.perceptionErrorKm, 0) /
    Math.max(1, edgeResiduals.length);
  const medianRelativeError = median(edgeResiduals.map((r) => r.relativeError));

  return {
    cityId: city.id,
    solverMode,
    landmarks,
    edgeResiduals,
    connectivity,
    rawStress: best.stress,
    stress1,
    rmseFitKm,
    converged: best.converged,
    iterations: best.iterations,
    restarts,
    multiStartStressSpread,
    procrustes: mainProcrustes,
    overallScaleFactor,
    meanAbsErrorKm,
    meanSignedErrorKm,
    medianRelativeError,
  };
}
