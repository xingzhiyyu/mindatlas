import type {
  CityConfig,
  CityVectorMap,
  DistanceObservation,
  FullAnalysisBundle,
} from '../types';
import { analyzeSpatialConsistency } from './consistency';
import { reconstructMentalMap, type ReconstructionOptions } from './reconstruction';
import { generateCognitiveReport } from './report';
import { buildDeformedMapBundle } from './tps';

export function runFullAnalysis(
  city: CityConfig,
  observations: DistanceObservation[],
  vectorMap: CityVectorMap | null,
  options: ReconstructionOptions = {},
): FullAnalysisBundle {
  const reconstruction = reconstructMentalMap(city, observations, options);
  const embeddability = analyzeSpatialConsistency(city, observations, reconstruction);
  const deformedMap = vectorMap
    ? buildDeformedMapBundle(city, vectorMap, reconstruction.landmarks)
    : null;
  const report = generateCognitiveReport(city, reconstruction, embeddability, deformedMap);

  return {
    reconstruction,
    embeddability,
    report,
    deformedMap,
  };
}
