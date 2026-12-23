/// <reference lib="webworker" />
import { runFullAnalysis } from '../core/pipeline';
import type { CityConfig, CityVectorMap, DistanceObservation, FullAnalysisBundle, SolverMode } from '../types';

export interface WorkerAnalyzeRequest {
  requestId: number;
  city: CityConfig;
  observations: DistanceObservation[];
  vectorMap: CityVectorMap | null;
  restarts?: number;
  solverMode?: SolverMode;
}

export interface WorkerAnalyzeResponse {
  requestId: number;
  ok: boolean;
  result?: FullAnalysisBundle;
  error?: string;
}

self.onmessage = (event: MessageEvent<WorkerAnalyzeRequest>) => {
  const { requestId, city, observations, vectorMap, restarts, solverMode } = event.data;
  try {
    const result = runFullAnalysis(city, observations, vectorMap, {
      restarts: restarts ?? 16,
      maxIterations: 450,
      solverMode: solverMode ?? 'topology-basin',
    });
    const response: WorkerAnalyzeResponse = { requestId, ok: true, result };
    self.postMessage(response);
  } catch (err) {
    const response: WorkerAnalyzeResponse = {
      requestId,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(response);
  }
};
