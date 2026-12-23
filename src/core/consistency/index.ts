import { EigenvalueDecomposition, Matrix, determinant } from 'ml-matrix';
import type {
  CityConfig,
  DistanceObservation,
  EmbeddabilityAnalysis,
  ReconstructionResult,
  TriangleViolation,
} from '../../types';
import { buildDistanceMatrix } from '../matrix';

/**
 * Compute 5x5 Cayley-Menger determinant for 4 points with mutual distances.
 * In 2D Euclidean space, a 4-point configuration has zero 3-volume => det(CM_4) = 0.
 * - det(CM_4) > 0: requires 3D Euclidean space (positive tetrahedron volume)
 * - det(CM_4) < 0: non-Euclidean (cannot embed even in R^3)
 */
export function cayleyMengerDet4(
  d01: number,
  d02: number,
  d03: number,
  d12: number,
  d13: number,
  d23: number,
): number {
  const m = new Matrix([
    [0, 1, 1, 1, 1],
    [1, 0, d01 * d01, d02 * d02, d03 * d03],
    [1, d01 * d01, 0, d12 * d12, d13 * d13],
    [1, d02 * d02, d12 * d12, 0, d23 * d23],
    [1, d03 * d03, d13 * d13, d23 * d23, 0],
  ]);
  return determinant(m);
}

/**
 * Check all completely observed triangles for triangle inequality violations,
 * inspect 4-clique Cayley-Menger determinants and centered Gram matrix eigenvalues,
 * and separate under-constraint, non-Euclidean geometry, and numerical error.
 */
export function analyzeSpatialConsistency(
  city: CityConfig,
  observations: DistanceObservation[],
  reconstruction: ReconstructionResult,
): EmbeddabilityAnalysis {
  const mat = buildDistanceMatrix(city, observations);
  const { landmarkIds, distances } = mat;
  const n = landmarkIds.length;

  let observedTrianglesCount = 0;
  const violatedTriangles: TriangleViolation[] = [];

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dij = distances[i][j];
      if (dij === null) continue;
      for (let k = j + 1; k < n; k++) {
        const dik = distances[i][k];
        const djk = distances[j][k];
        if (dik === null || djk === null) continue;

        observedTrianglesCount++;
        const sides = [
          { from: landmarkIds[i], to: landmarkIds[j], distKm: dij },
          { from: landmarkIds[j], to: landmarkIds[k], distKm: djk },
          { from: landmarkIds[i], to: landmarkIds[k], distKm: dik },
        ].sort((a, b) => b.distKm - a.distKm);

        const longest = sides[0];
        const s1 = sides[1];
        const s2 = sides[2];
        const excessKm = longest.distKm - (s1.distKm + s2.distKm);

        if (excessKm > 1e-6) {
          violatedTriangles.push({
            idA: landmarkIds[i],
            idB: landmarkIds[j],
            idC: landmarkIds[k],
            longEdge: longest,
            shortEdge1: s1,
            shortEdge2: s2,
            excessKm,
            violationRatio: longest.distKm / Math.max(1e-9, s1.distKm + s2.distKm),
          });
        }
      }
    }
  }

  violatedTriangles.sort((a, b) => b.excessKm - a.excessKm);
  const violationRate =
    observedTrianglesCount > 0 ? violatedTriangles.length / observedTrianglesCount : 0;

  // Check all completely observed 4-cliques via normalized Cayley-Menger determinant
  let observed4CliquesCount = 0;
  let nonEuclidean4CliqueCount = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const d01 = distances[i][j];
      if (d01 === null) continue;
      for (let k = j + 1; k < n; k++) {
        const d02 = distances[i][k];
        const d12 = distances[j][k];
        if (d02 === null || d12 === null) continue;
        for (let l = k + 1; l < n; l++) {
          const d03 = distances[i][l];
          const d13 = distances[j][l];
          const d23 = distances[k][l];
          if (d03 === null || d13 === null || d23 === null) continue;

          observed4CliquesCount++;
          const scale = (d01 + d02 + d03 + d12 + d13 + d23) / 6;
          const det = cayleyMengerDet4(d01, d02, d03, d12, d13, d23);
          const normalized = Math.abs(det) / Math.max(1e-9, Math.pow(scale, 6));
          // In exact 2D Euclidean space, normalized det == 0. Threshold 0.05 catches genuine curvature / non-Euclidean distortion.
          if (normalized > 0.05) {
            nonEuclidean4CliqueCount++;
          }
        }
      }
    }
  }

  // Eigenvalue spectrum of centered Gram matrix B = -0.5 J D^(2) J
  // Prefer largest complete clique if >= 4 nodes; otherwise use observed nodes with reconstructed distances filling unobserved pairs ONLY for Gram inspection
  let gramPositiveRatio = 1;
  let gramTop2VarianceShare = 1;
  let gramNegativeEnergyRatio = 0;

  const observedIndices: number[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (distances[i][j] !== null) {
        observedIndices.push(i);
        break;
      }
    }
  }

  // Find a dense core (all observed if <= 10 and complete, or maximal clique >= 3)
  const completeNodes = findGreedyMaxClique(observedIndices, distances);
  const gramNodes = completeNodes.length >= 3 ? completeNodes : observedIndices;

  if (gramNodes.length >= 3) {
    const k = gramNodes.length;
    const recMap = new Map(reconstruction.landmarks.map((l) => [l.id, l.mentalPos]));
    const D2 = Matrix.zeros(k, k);
    for (let a = 0; a < k; a++) {
      for (let b = a + 1; b < k; b++) {
        const ia = gramNodes[a];
        const ib = gramNodes[b];
        let d = distances[ia][ib];
        if (d === null) {
          const pa = recMap.get(landmarkIds[ia]);
          const pb = recMap.get(landmarkIds[ib]);
          d = pa && pb ? Math.hypot(pa.x - pb.x, pa.y - pb.y) : mat.trueDistances[ia][ib];
        }
        D2.set(a, b, d * d);
        D2.set(b, a, d * d);
      }
    }

    const rowMeans = new Array<number>(k).fill(0);
    let grand = 0;
    for (let a = 0; a < k; a++) {
      let s = 0;
      for (let b = 0; b < k; b++) s += D2.get(a, b);
      rowMeans[a] = s / k;
      grand += s;
    }
    grand /= k * k;

    const B = Matrix.zeros(k, k);
    for (let a = 0; a < k; a++) {
      for (let b = 0; b < k; b++) {
        B.set(a, b, -0.5 * (D2.get(a, b) - rowMeans[a] - rowMeans[b] + grand));
      }
    }

    try {
      const evd = new EigenvalueDecomposition(B, { assumeSymmetric: true });
      const vals = [...evd.realEigenvalues].sort((a, b) => b - a);
      const posSum = vals.filter((v) => v > 1e-8).reduce((a, b) => a + b, 0);
      const negSum = vals.filter((v) => v < -1e-8).reduce((a, b) => a + Math.abs(b), 0);
      const absSum = posSum + negSum;

      if (absSum > 1e-9) {
        gramPositiveRatio = posSum / absSum;
        gramNegativeEnergyRatio = negSum / absSum;
      }
      if (posSum > 1e-9) {
        const top2 = Math.max(0, vals[0] ?? 0) + Math.max(0, vals[1] ?? 0);
        gramTop2VarianceShare = Math.min(1, top2 / posSum);
      }
    } catch {
      // keep defaults
    }
  }

  // Three-way diagnostic attribution (0..1 scores)
  const conn = reconstruction.connectivity;
  const dofTarget = Math.max(1, 2 * conn.observedLandmarks - 3);
  const edgeDeficit = conn.observedLandmarks >= 3
    ? Math.max(0, 1 - conn.observedEdges / dofTarget)
    : 1;
  const weakFraction =
    conn.observedLandmarks > 0
      ? (conn.underConstrainedIds.length + 0.4 * conn.weaklyConstrainedIds.length) /
        conn.observedLandmarks
      : 1;
  const bridgeFraction =
    conn.observedEdges > 0 ? conn.bridges.length / conn.observedEdges : 1;
  const underConstrainedScore = Math.min(
    1,
    (conn.isConnected ? 0 : 0.45) +
      Math.max(edgeDeficit, weakFraction * 0.85, bridgeFraction * 0.75),
  );

  const cliqueNonEuc =
    observed4CliquesCount > 0 ? nonEuclidean4CliqueCount / observed4CliquesCount : 0;
  const nonEuclideanScore = Math.min(
    1,
    Math.max(
      violationRate * 1.4,
      gramNegativeEnergyRatio * 2.5,
      (1 - gramTop2VarianceShare) * 1.4,
      cliqueNonEuc * 0.7,
    ),
  );

  const relSpread =
    reconstruction.rawStress > 1e-6
      ? reconstruction.multiStartStressSpread / reconstruction.rawStress
      : reconstruction.multiStartStressSpread;
  const numericalErrorScore = Math.min(
    1,
    (!reconstruction.converged ? 0.6 : 0) + Math.min(0.6, relSpread * 2),
  );

  let primaryFactor: EmbeddabilityAnalysis['diagnosis']['primaryFactor'] = 'well-embedded';
  if (underConstrainedScore >= 0.45 && underConstrainedScore >= nonEuclideanScore) {
    primaryFactor = 'under-constrained';
  } else if (nonEuclideanScore >= 0.2 || violatedTriangles.length > 0 || reconstruction.stress1 > 0.08) {
    primaryFactor = 'non-euclidean';
  } else if (numericalErrorScore >= 0.25) {
    primaryFactor = 'numerical';
  }

  return {
    observedTrianglesCount,
    violatedTriangles,
    violationRate,
    observed4CliquesCount,
    nonEuclidean4CliqueCount,
    gramPositiveRatio,
    gramTop2VarianceShare,
    gramNegativeEnergyRatio,
    diagnosis: {
      underConstrainedScore,
      nonEuclideanScore,
      numericalErrorScore,
      primaryFactor,
    },
  };
}

function findGreedyMaxClique(nodes: number[], distances: (number | null)[][]): number[] {
  let best: number[] = [];
  for (const start of nodes) {
    const clique = [start];
    for (const cand of nodes) {
      if (cand === start) continue;
      if (clique.every((u) => distances[u][cand] !== null)) {
        clique.push(cand);
      }
    }
    if (clique.length > best.length) best = clique;
  }
  return best;
}
