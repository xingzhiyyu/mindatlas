import type {
  CityConfig,
  CognitiveReport,
  DeformedMapBundle,
  EmbeddabilityAnalysis,
  ReconstructionResult,
  ReportInsight,
} from '../../types';

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

/**
 * Deterministic cognitive cartography report generator.
 * Strictly guards against overclaiming when observations are sparse.
 */
export function generateCognitiveReport(
  city: CityConfig,
  reconstruction: ReconstructionResult,
  embeddability: EmbeddabilityAnalysis,
  deformedMap: DeformedMapBundle | null,
): CognitiveReport {
  const edges = reconstruction.edgeResiduals;
  const observedEdges = edges.length;
  const observedLandmarks = reconstruction.connectivity.observedLandmarks;
  const totalLandmarks = city.landmarks.length;

  const hasEnoughData = observedEdges >= 6 && observedLandmarks >= 4;
  const overallScalePct = Math.round((reconstruction.overallScaleFactor - 1) * 100);

  // 1. Barrier effect (e.g. Victoria Harbour, Huangpu River, Yodo River)
  const crossBarrierEdges = edges.filter((e) => e.isCrossBarrier && e.trueKm > 0.2);
  const barrierSufficient = crossBarrierEdges.length >= 2;
  const barrierMeanRatio = barrierSufficient
    ? mean(crossBarrierEdges.map((e) => e.estimatedKm / e.trueKm))
    : 1;
  const barrierPctDiff = Math.round((barrierMeanRatio - 1) * 100);

  // 2. Center vs periphery comparison
  const coreEdges = edges.filter((e) => e.zonePair === 'core' && e.trueKm > 0.2);
  const peripheryEdges = edges.filter((e) => e.zonePair === 'periphery' && e.trueKm > 0.2);
  const centerPeripherySufficient = coreEdges.length >= 2 && peripheryEdges.length >= 2;
  const coreMeanRatio = coreEdges.length > 0 ? mean(coreEdges.map((e) => e.estimatedKm / e.trueKm)) : 1;
  const peripheryMeanRatio =
    peripheryEdges.length > 0 ? mean(peripheryEdges.map((e) => e.estimatedKm / e.trueKm)) : 1;

  // 3. Extremes
  const sortedByRel = [...edges].sort((a, b) => b.relativeError - a.relativeError);
  const mostOverestimated =
    sortedByRel.length > 0 && sortedByRel[0].relativeError > 0.05 ? sortedByRel[0] : null;
  const mostUnderestimated =
    sortedByRel.length > 0 && sortedByRel[sortedByRel.length - 1].relativeError < -0.05
      ? sortedByRel[sortedByRel.length - 1]
      : null;

  const insights: ReportInsight[] = [];

  if (!hasEnoughData) {
    insights.push({
      id: 'insufficient-overall',
      kind: 'insufficient',
      severity: 'warning',
      params: {
        observedEdges,
        observedLandmarks,
        totalLandmarks,
      },
    });
  } else {
    // Overall scale insight
    if (Math.abs(overallScalePct) >= 8) {
      insights.push({
        id: 'overall-scale',
        kind: 'scale',
        severity: Math.abs(overallScalePct) >= 30 ? 'notable' : 'info',
        params: {
          direction: overallScalePct > 0 ? 'expanded' : 'compressed',
          pct: Math.abs(overallScalePct),
          scaleFactor: Number(reconstruction.overallScaleFactor.toFixed(2)),
        },
      });
    } else {
      insights.push({
        id: 'overall-scale-calibrated',
        kind: 'scale',
        severity: 'info',
        params: {
          direction: 'calibrated',
          pct: Math.abs(overallScalePct),
          scaleFactor: Number(reconstruction.overallScaleFactor.toFixed(2)),
        },
      });
    }
  }

  // Barrier insight (only if >= 2 cross-barrier pairs observed)
  if (barrierSufficient && Math.abs(barrierPctDiff) >= 12) {
    insights.push({
      id: 'barrier-effect',
      kind: 'barrier',
      severity: Math.abs(barrierPctDiff) >= 35 ? 'notable' : 'info',
      params: {
        direction: barrierPctDiff > 0 ? 'wider' : 'narrower',
        pct: Math.abs(barrierPctDiff),
        pairCount: crossBarrierEdges.length,
      },
    });
  }

  // Center vs Periphery insight (only when both core & periphery have >= 2 observed pairs)
  if (centerPeripherySufficient) {
    const coreAbsErr = Math.abs(coreMeanRatio - 1);
    const periphAbsErr = Math.abs(peripheryMeanRatio - 1);
    const corePct = Math.round((coreMeanRatio - 1) * 100);
    const periphPct = Math.round((peripheryMeanRatio - 1) * 100);

    let pattern = 'similar';
    if (corePct > 15 && periphAbsErr < coreAbsErr * 0.7) {
      pattern = 'core-over-periph-accurate';
    } else if (periphPct < -15 && coreAbsErr < periphAbsErr * 0.7) {
      pattern = 'periph-compressed-core-accurate';
    } else if (coreMeanRatio - peripheryMeanRatio > 0.2) {
      pattern = 'core-expanded-relative';
    } else if (peripheryMeanRatio - coreMeanRatio > 0.2) {
      pattern = 'periph-expanded-relative';
    }

    insights.push({
      id: 'center-periphery',
      kind: 'center-periphery',
      severity: pattern === 'similar' ? 'info' : 'notable',
      params: {
        pattern,
        corePct,
        periphPct,
        coreCount: coreEdges.length,
        periphCount: peripheryEdges.length,
      },
    });
  }

  // Triangle inequality & non-Euclidean consistency insight
  if (embeddability.violatedTriangles.length > 0) {
    const worst = embeddability.violatedTriangles[0];
    insights.push({
      id: 'triangle-violation',
      kind: 'consistency',
      severity: 'warning',
      params: {
        violatedCount: embeddability.violatedTriangles.length,
        totalTriangles: embeddability.observedTrianglesCount,
        worstExcessKm: Number(worst.excessKm.toFixed(2)),
        stress1: Number(reconstruction.stress1.toFixed(3)),
      },
    });
  }

  // Map folding / Jacobian insight
  if (deformedMap && deformedMap.rawSummary.hasSevereFolding) {
    insights.push({
      id: 'jacobian-folding',
      kind: 'distortion',
      severity: 'warning',
      params: {
        foldedPct: Math.round(deformedMap.rawSummary.foldedFraction * 100),
        minDet: Number(deformedMap.rawSummary.minDet.toFixed(2)),
      },
    });
  }

  // Partial coverage reminder if not all landmarks are well-constrained
  if (
    hasEnoughData &&
    (!reconstruction.connectivity.isGeometricallySufficient ||
      observedLandmarks < Math.floor(totalLandmarks * 0.6))
  ) {
    insights.push({
      id: 'partial-coverage-caveat',
      kind: 'insufficient',
      severity: 'info',
      params: {
        observedEdges,
        observedLandmarks,
        totalLandmarks,
      },
    });
  }

  return {
    cityId: city.id,
    observedEdges,
    observedLandmarks,
    totalLandmarks,
    hasEnoughData,
    overallScalePct,
    barrierEffect: {
      sufficient: barrierSufficient,
      pairCount: crossBarrierEdges.length,
      meanRatio: barrierMeanRatio,
      pctDiff: barrierPctDiff,
    },
    centerVsPeriphery: {
      sufficient: centerPeripherySufficient,
      corePairCount: coreEdges.length,
      peripheryPairCount: peripheryEdges.length,
      coreMeanRatio,
      peripheryMeanRatio,
    },
    mostOverestimated,
    mostUnderestimated,
    insights,
  };
}
