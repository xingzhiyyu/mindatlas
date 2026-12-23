import type {
  CityConfig,
  DistanceObservation,
  DistancePairEdge,
  GraphConnectivity,
} from '../../types';
import { euclidean2D, projectCityLandmarks } from '../projection';

export interface SparseDistanceMatrix {
  landmarkIds: string[];
  indexById: Map<string, number>;
  /** Symmetric n x n matrix of estimated distances in km, or null if unobserved */
  distances: (number | null)[][];
  /** Symmetric n x n matrix of optimization weights (0 if unobserved) */
  weights: number[][];
  /** Symmetric n x n matrix of true planar distances in km */
  trueDistances: number[][];
  /** Unique undirected observed edges */
  edges: DistancePairEdge[];
  /** Landmarks explicitly marked as unknown by the user */
  unknownLandmarkIds: Set<string>;
}

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

export function isCrossBarrierPair(city: CityConfig, idA: string, idB: string): boolean {
  const lmA = city.landmarks.find((l) => l.id === idA);
  const lmB = city.landmarks.find((l) => l.id === idB);
  if (!lmA || !lmB) return false;
  const inA1 = city.barrier.sideA.includes(lmA.barrierSide);
  const inB1 = city.barrier.sideB.includes(lmA.barrierSide);
  const inA2 = city.barrier.sideA.includes(lmB.barrierSide);
  const inB2 = city.barrier.sideB.includes(lmB.barrierSide);
  return (inA1 && inB2) || (inB1 && inA2);
}

export function classifyZonePair(city: CityConfig, idA: string, idB: string): 'core' | 'periphery' | 'mixed' {
  const lmA = city.landmarks.find((l) => l.id === idA);
  const lmB = city.landmarks.find((l) => l.id === idB);
  if (!lmA || !lmB) return 'mixed';
  if (lmA.zone === 'core' && lmB.zone === 'core') return 'core';
  if (lmA.zone === 'outer' && lmB.zone === 'outer') return 'periphery';
  return 'mixed';
}

export interface MatrixBuildOptions {
  /** If true, weight edges gently by confidence (0.75 / 1.0 / 1.25). Default false (uniform weight 1.0). */
  weightByConfidence?: boolean;
}

/**
 * Construct a sparse symmetric distance matrix from user observations.
 * Strictly preserves raw user distance estimates without altering or clamping them toward reality.
 */
export function buildDistanceMatrix(
  city: CityConfig,
  observations: DistanceObservation[],
  options: MatrixBuildOptions = {},
): SparseDistanceMatrix {
  const { projected, byId } = projectCityLandmarks(city);
  const landmarkIds = projected.map((p) => p.id);
  const n = landmarkIds.length;
  const indexById = new Map<string, number>();
  landmarkIds.forEach((id, idx) => indexById.set(id, idx));

  const distances: (number | null)[][] = Array.from({ length: n }, () => Array(n).fill(null));
  const weights: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  const trueDistances: number[][] = Array.from({ length: n }, () => Array(n).fill(0));

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const d = euclidean2D(projected[i], projected[j]);
      trueDistances[i][j] = d;
      trueDistances[j][i] = d;
    }
  }

  const unknownLandmarkIds = new Set<string>();
  const latestByPair = new Map<string, DistanceObservation>();

  for (const obs of observations) {
    if (obs.status === 'unknown_a') unknownLandmarkIds.add(obs.landmarkA);
    if (obs.status === 'unknown_b') unknownLandmarkIds.add(obs.landmarkB);
    if (obs.status === 'unknown_both') {
      unknownLandmarkIds.add(obs.landmarkA);
      unknownLandmarkIds.add(obs.landmarkB);
    }
    if (
      obs.status === 'answered' &&
      obs.estimatedKm !== null &&
      Number.isFinite(obs.estimatedKm) &&
      obs.estimatedKm > 0
    ) {
      const i = indexById.get(obs.landmarkA);
      const j = indexById.get(obs.landmarkB);
      if (i !== undefined && j !== undefined && i !== j) {
        latestByPair.set(pairKey(obs.landmarkA, obs.landmarkB), obs);
      }
    }
  }

  const edges: DistancePairEdge[] = [];
  for (const obs of latestByPair.values()) {
    const iRaw = indexById.get(obs.landmarkA)!;
    const jRaw = indexById.get(obs.landmarkB)!;
    const i = Math.min(iRaw, jRaw);
    const j = Math.max(iRaw, jRaw);
    const idA = landmarkIds[i];
    const idB = landmarkIds[j];
    const estimatedKm = obs.estimatedKm!;
    const trueKm = euclidean2D(byId.get(idA)!, byId.get(idB)!);

    let w = 1.0;
    if (options.weightByConfidence) {
      w = obs.confidence === 3 ? 1.25 : obs.confidence === 1 ? 0.75 : 1.0;
    }

    distances[i][j] = estimatedKm;
    distances[j][i] = estimatedKm;
    weights[i][j] = w;
    weights[j][i] = w;

    edges.push({
      i,
      j,
      idA,
      idB,
      estimatedKm,
      trueKm,
      weight: w,
      confidence: obs.confidence,
    });
  }

  edges.sort((a, b) => (a.i !== b.i ? a.i - b.i : a.j - b.j));

  return {
    landmarkIds,
    indexById,
    distances,
    weights,
    trueDistances,
    edges,
    unknownLandmarkIds,
  };
}

/**
 * Analyze observation graph connectivity, bridges, degree distribution,
 * and generic 2D geometric constraint sufficiency.
 */
export function analyzeConnectivity(
  landmarkIds: string[],
  edges: DistancePairEdge[],
): GraphConnectivity {
  const n = landmarkIds.length;
  const adj = new Map<string, Set<string>>();
  for (const id of landmarkIds) {
    adj.set(id, new Set());
  }
  for (const e of edges) {
    adj.get(e.idA)?.add(e.idB);
    adj.get(e.idB)?.add(e.idA);
  }

  const observedIds = landmarkIds.filter((id) => (adj.get(id)?.size ?? 0) > 0);
  const isolatedIds = landmarkIds.filter((id) => (adj.get(id)?.size ?? 0) === 0);

  // Connected components among observed landmarks
  const visited = new Set<string>();
  const components: string[][] = [];
  for (const id of observedIds) {
    if (visited.has(id)) continue;
    const comp: string[] = [];
    const queue = [id];
    visited.add(id);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      comp.push(curr);
      for (const next of adj.get(curr) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    components.push(comp);
  }
  components.sort((a, b) => b.length - a.length);

  // Tarjan's bridge-finding algorithm
  const disc = new Map<string, number>();
  const low = new Map<string, number>();
  const bridges: Array<[string, string]> = [];
  let timer = 0;

  function dfsBridge(u: string, parent: string | null) {
    timer++;
    disc.set(u, timer);
    low.set(u, timer);
    for (const v of adj.get(u) ?? []) {
      if (v === parent) continue;
      if (!disc.has(v)) {
        dfsBridge(v, u);
        low.set(u, Math.min(low.get(u)!, low.get(v)!));
        if (low.get(v)! > disc.get(u)!) {
          bridges.push([u, v]);
        }
      } else {
        low.set(u, Math.min(low.get(u)!, disc.get(v)!));
      }
    }
  }

  for (const id of observedIds) {
    if (!disc.has(id)) {
      dfsBridge(id, null);
    }
  }

  const underConstrainedIds = observedIds.filter((id) => (adj.get(id)?.size ?? 0) < 2);
  const weaklyConstrainedIds = observedIds.filter((id) => (adj.get(id)?.size ?? 0) === 2);

  const observedCount = observedIds.length;
  const possibleEdges = (n * (n - 1)) / 2;
  const averageDegree = observedCount > 0 ? (2 * edges.length) / observedCount : 0;
  const isConnected = components.length <= 1 && observedCount > 0;

  // Laman's necessary condition for generic 2D rigidity: m >= 2n - 3, connected, no degree-1 leaves, no bridges (for n>=3)
  const isGeometricallySufficient =
    observedCount >= 3 &&
    isConnected &&
    edges.length >= 2 * observedCount - 3 &&
    underConstrainedIds.length === 0 &&
    bridges.length === 0;

  return {
    totalLandmarks: n,
    observedLandmarks: observedCount,
    observedEdges: edges.length,
    possibleEdges,
    density: possibleEdges > 0 ? edges.length / possibleEdges : 0,
    components,
    isConnected,
    isolatedIds,
    underConstrainedIds,
    weaklyConstrainedIds,
    bridges,
    averageDegree,
    isGeometricallySufficient,
  };
}
