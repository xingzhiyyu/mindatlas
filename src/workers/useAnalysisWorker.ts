import { useCallback, useEffect, useRef, useState } from 'react';
import { runFullAnalysis } from '../core/pipeline';
import type { CityConfig, CityVectorMap, DistanceObservation, FullAnalysisBundle, SolverMode } from '../types';
import type { WorkerAnalyzeRequest, WorkerAnalyzeResponse } from './reconstruction.worker';

export function useAnalysisWorker() {
  const workerRef = useRef<Worker | null>(null);
  const requestIdRef = useRef(0);
  const [isComputing, setIsComputing] = useState(false);
  const [analysis, setAnalysis] = useState<FullAnalysisBundle | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const worker = new Worker(new URL('./reconstruction.worker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (event: MessageEvent<WorkerAnalyzeResponse>) => {
        const data = event.data;
        if (data.requestId !== requestIdRef.current) return;
        setIsComputing(false);
        if (data.ok && data.result) {
          setAnalysis(data.result);
          setError(null);
        } else {
          setError(data.error ?? 'Worker error');
        }
      };
      worker.onerror = (err) => {
        setIsComputing(false);
        setError(err.message || 'Worker failed');
      };
      workerRef.current = worker;
      return () => {
        worker.terminate();
        workerRef.current = null;
      };
    } catch {
      return undefined;
    }
  }, []);

  const compute = useCallback(
    (
      city: CityConfig,
      observations: DistanceObservation[],
      vectorMap: CityVectorMap | null,
      solverMode: SolverMode = 'topology-basin',
    ) => {
      const id = ++requestIdRef.current;
      setIsComputing(true);
      setError(null);

      if (workerRef.current) {
        const req: WorkerAnalyzeRequest = {
          requestId: id,
          city,
          observations,
          vectorMap,
          restarts: 16,
          solverMode,
        };
        workerRef.current.postMessage(req);
      } else {
        // Fallback if Web Worker unavailable
        try {
          const result = runFullAnalysis(city, observations, vectorMap, { solverMode });
          if (id === requestIdRef.current) {
            setAnalysis(result);
            setIsComputing(false);
          }
        } catch (err) {
          if (id === requestIdRef.current) {
            setError(err instanceof Error ? err.message : String(err));
            setIsComputing(false);
          }
        }
      }
    },
    [],
  );

  const reset = useCallback(() => {
    requestIdRef.current++;
    setAnalysis(null);
    setError(null);
    setIsComputing(false);
  }, []);

  return { analysis, isComputing, error, compute, reset };
}
