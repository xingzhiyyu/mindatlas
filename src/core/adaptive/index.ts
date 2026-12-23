import type {
  CityConfig,
  DistanceObservation,
  ReconstructionResult,
} from '../../types';
import {
  analyzeConnectivity,
  buildDistanceMatrix,
  isCrossBarrierPair,
  pairKey,
} from '../matrix';
import { euclidean2D, projectCityLandmarks } from '../projection';

export type QuestionPhase = 'connectivity' | 'rigidity' | 'refinement' | 'complete';

export interface NextQuestionSelection {
  landmarkA: string;
  landmarkB: string;
  phase: QuestionPhase;
  reason: string;
}

function distanceBucket(trueKm: number): 'short' | 'medium' | 'long' {
  if (trueKm < 3.5) return 'short';
  if (trueKm < 9.0) return 'medium';
  return 'long';
}

/**
 * Compute shortest-path hop distances in the current answered observation graph.
 */
function bfsHopDistances(
  ids: string[],
  adj: Map<string, Set<string>>,
  source: string,
): Map<string, number> {
  const dist = new Map<string, number>();
  dist.set(source, 0);
  const queue = [source];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    const d = dist.get(curr)!;
    for (const next of adj.get(curr) ?? []) {
      if (!dist.has(next)) {
        dist.set(next, d + 1);
        queue.push(next);
      }
    }
  }
  for (const id of ids) {
    if (!dist.has(id)) dist.set(id, Infinity);
  }
  return dist;
}

/**
 * Adaptive question selector.
 *
 * Strategy:
 * 1. Connectivity phase: establish a spanning tree covering all known landmarks,
 *    starting from prominent anchor landmarks.
 * 2. Rigidity phase: ensure every observed known landmark reaches degree >= 3 (or >= 2
 *    first, eliminating bridges and hinge freedoms) so 2D triangulation is locked down.
 * 3. Refinement phase: select unasked pairs maximizing reconstruction uncertainty reduction
 *    while balancing short/medium/long distances, cross-barrier (harbour/river), and
 *    cross-region pairs.
 *
 * Strictly:
 * - Never asks an already-asked pair again.
 * - Downweights/skips landmarks the user marked as "don't know".
 * - Never nudges users to revise answers to remove contradictions.
 */
export function selectNextQuestion(
  city: CityConfig,
  observations: DistanceObservation[],
  currentReconstruction?: ReconstructionResult | null,
): NextQuestionSelection | null {
  const { byId } = projectCityLandmarks(city);
  const mat = buildDistanceMatrix(city, observations);
  const conn = analyzeConnectivity(mat.landmarkIds, mat.edges);

  const askedPairs = new Set<string>();
  const unknownCounts = new Map<string, number>();
  const noIdeaPairs = new Set<string>();

  for (const obs of observations) {
    askedPairs.add(pairKey(obs.landmarkA, obs.landmarkB));
    if (obs.status === 'unknown_a' || obs.status === 'unknown_both') {
      unknownCounts.set(obs.landmarkA, (unknownCounts.get(obs.landmarkA) ?? 0) + 1);
    }
    if (obs.status === 'unknown_b' || obs.status === 'unknown_both') {
      unknownCounts.set(obs.landmarkB, (unknownCounts.get(obs.landmarkB) ?? 0) + 1);
    }
    if (obs.status === 'no_idea') {
      noIdeaPairs.add(pairKey(obs.landmarkA, obs.landmarkB));
    }
  }

  // Known (eligible) landmarks — landmarks marked unknown are strongly deprioritized
  const landmarkById = new Map(city.landmarks.map((l) => [l.id, l]));
  const knownLandmarks = city.landmarks.filter((l) => (unknownCounts.get(l.id) ?? 0) === 0);
  const activePool = knownLandmarks.length >= 3 ? knownLandmarks : city.landmarks;

  const adj = new Map<string, Set<string>>();
  for (const l of city.landmarks) adj.set(l.id, new Set());
  for (const e of mat.edges) {
    adj.get(e.idA)?.add(e.idB);
    adj.get(e.idB)?.add(e.idA);
  }

  const degree = (id: string) => adj.get(id)?.size ?? 0;
  const trueDist = (a: string, b: string) => euclidean2D(byId.get(a)!, byId.get(b)!);

  // Track answered distribution across buckets & barriers for diversity balance
  const bucketCounts = { short: 0, medium: 0, long: 0 };
  let crossBarrierCount = 0;
  let crossRegionCount = 0;
  for (const e of mat.edges) {
    bucketCounts[distanceBucket(e.trueKm)]++;
    if (isCrossBarrierPair(city, e.idA, e.idB)) crossBarrierCount++;
    if (landmarkById.get(e.idA)?.region !== landmarkById.get(e.idB)?.region) {
      crossRegionCount++;
    }
  }
  const totalAnswered = Math.max(1, mat.edges.length);

  // Generate all unasked candidate pairs among active landmarks
  const candidates: Array<{ a: string; b: string; trueKm: number }> = [];
  for (let i = 0; i < activePool.length; i++) {
    for (let j = i + 1; j < activePool.length; j++) {
      const a = activePool[i].id;
      const b = activePool[j].id;
      if (askedPairs.has(pairKey(a, b))) continue;
      candidates.push({ a, b, trueKm: trueDist(a, b) });
    }
  }

  if (candidates.length === 0) return null;

  // First question: pick two iconic anchor landmarks with medium/cross-barrier span
  if (mat.edges.length === 0) {
    let best = candidates[0];
    let bestScore = -Infinity;
    for (const c of candidates) {
      const la = landmarkById.get(c.a)!;
      const lb = landmarkById.get(c.b)!;
      const prom = la.prominence + lb.prominence;
      const cross = isCrossBarrierPair(city, c.a, c.b) ? 2.5 : 0;
      const idealDist = -Math.abs(c.trueKm - 4.5) * 0.4;
      const score = prom + cross + idealDist;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return {
      landmarkA: best.a,
      landmarkB: best.b,
      phase: 'connectivity',
      reason: 'initial-anchor-pair',
    };
  }

  // Main connected component
  const mainComp = new Set(conn.components[0] ?? []);
  const unvisitedKnown = activePool.filter((l) => !mainComp.has(l.id));

  // PHASE 1: Connectivity — connect every known landmark into a single spanning component
  if (unvisitedKnown.length > 0) {
    let best: { a: string; b: string } | null = null;
    let bestScore = -Infinity;

    for (const c of candidates) {
      const aIn = mainComp.has(c.a);
      const bIn = mainComp.has(c.b);
      if (aIn === bIn) continue; // need one inside, one outside main component

      const outside = aIn ? landmarkById.get(c.b)! : landmarkById.get(c.a)!;
      const inside = aIn ? landmarkById.get(c.a)! : landmarkById.get(c.b)!;
      const insideDeg = degree(inside.id);

      // Prefer connecting prominent landmarks to well-placed anchors without creating huge star hubs
      let score = outside.prominence * 2.2 + inside.prominence * 0.6 - insideDeg * 0.7;

      // Balance distance buckets
      const bucket = distanceBucket(c.trueKm);
      const bucketShare = bucketCounts[bucket] / totalAnswered;
      score += (0.33 - bucketShare) * 4.5;

      // Encourage cross-barrier & cross-region links
      if (isCrossBarrierPair(city, c.a, c.b) && crossBarrierCount / totalAnswered < 0.35) {
        score += 2.2;
      }
      if (outside.region !== inside.region && crossRegionCount / totalAnswered < 0.55) {
        score += 1.0;
      }

      // Slightly prefer moderate distances over extreme outliers for first attachment
      score -= Math.abs(c.trueKm - 6.0) * 0.12;

      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }

    if (best) {
      return {
        landmarkA: best.a,
        landmarkB: best.b,
        phase: 'connectivity',
        reason: 'connect-remaining-landmark',
      };
    }
  }

  // PHASE 2: Geometric rigidity & triangulation (lift degree-1/degree-2 nodes & eliminate bridges)
  const lowDegNodes = activePool.filter((l) => degree(l.id) < 3);
  if (lowDegNodes.length > 0 || !conn.isGeometricallySufficient) {
    const hopCache = new Map<string, Map<string, number>>();
    const getHops = (src: string) => {
      let m = hopCache.get(src);
      if (!m) {
        m = bfsHopDistances(mat.landmarkIds, adj, src);
        hopCache.set(src, m);
      }
      return m;
    };

    const bridgeNodes = new Set<string>();
    for (const [u, v] of conn.bridges) {
      bridgeNodes.add(u);
      bridgeNodes.add(v);
    }

    let best: { a: string; b: string } | null = null;
    let bestScore = -Infinity;

    for (const c of candidates) {
      const da = degree(c.a);
      const db = degree(c.b);
      if (da >= 3 && db >= 3 && conn.bridges.length === 0) continue;

      const minDeg = Math.min(da, db);
      const hops = getHops(c.a).get(c.b) ?? 4;

      // Strongly prioritize raising degree 1 -> 2, then 2 -> 3
      let score = 0;
      if (minDeg <= 1) score += 14;
      else if (minDeg === 2) score += 8;
      if (da <= 2 && db <= 2) score += 4;

      // Closing a 2-hop wedge into a triangle locks local orientation & enables triangle inequality checks
      if (hops === 2) score += 6.2;
      else if (hops >= 3 && Number.isFinite(hops)) score += 3.2;

      if (bridgeNodes.has(c.a) || bridgeNodes.has(c.b)) score += 3.0;

      // Balance distance buckets & barriers
      const bucket = distanceBucket(c.trueKm);
      score += (0.33 - bucketCounts[bucket] / totalAnswered) * 4.0;
      if (isCrossBarrierPair(city, c.a, c.b) && crossBarrierCount / totalAnswered < 0.35) {
        score += 2.4;
      }
      if (landmarkById.get(c.a)?.region !== landmarkById.get(c.b)?.region) {
        score += 0.8;
      }

      // Avoid overloading a single super-hub
      score -= Math.max(da, db) * 0.45;

      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }

    if (best) {
      return {
        landmarkA: best.a,
        landmarkB: best.b,
        phase: 'rigidity',
        reason: 'strengthen-2d-triangulation',
      };
    }
  }

  // PHASE 3: Uncertainty reduction & spatial coverage refinement
  const uncertaintyById = new Map<string, number>();
  if (currentReconstruction) {
    for (const lm of currentReconstruction.landmarks) {
      uncertaintyById.set(lm.id, Number.isFinite(lm.uncertaintyKm) ? lm.uncertaintyKm : 3);
    }
  }

  const hopCache = new Map<string, Map<string, number>>();
  const getHops = (src: string) => {
    let m = hopCache.get(src);
    if (!m) {
      m = bfsHopDistances(mat.landmarkIds, adj, src);
      hopCache.set(src, m);
    }
    return m;
  };

  let best = candidates[0];
  let bestScore = -Infinity;

  for (const c of candidates) {
    const ua = uncertaintyById.get(c.a) ?? 1;
    const ub = uncertaintyById.get(c.b) ?? 1;
    const hops = Math.min(5, getHops(c.a).get(c.b) ?? 3);

    let score = (ua + ub) * 2.5 + hops * 1.8;

    const bucket = distanceBucket(c.trueKm);
    score += (0.33 - bucketCounts[bucket] / totalAnswered) * 5.0;

    if (isCrossBarrierPair(city, c.a, c.b) && crossBarrierCount / totalAnswered < 0.38) {
      score += 2.6;
    }
    if (
      landmarkById.get(c.a)?.zone === 'outer' &&
      landmarkById.get(c.b)?.zone === 'outer'
    ) {
      score += 1.4;
    }

    score -= (degree(c.a) + degree(c.b)) * 0.25;

    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }

  return {
    landmarkA: best.a,
    landmarkB: best.b,
    phase: 'refinement',
    reason: 'reduce-reconstruction-uncertainty',
  };
}
