import type {
  CityId,
  CityVectorMap,
  DistanceObservation,
  GroupAggregationResult,
  ParticipantProfile,
  SolverMode,
} from '../types';

export interface GroupStudyApiResponse {
  cityId: CityId;
  comparison: string;
  totalSessions: number;
  countsByCity: Record<string, number>;
  cohorts: Array<{
    key: string;
    label: string;
    result: GroupAggregationResult;
  }>;
}

const MAP_DATA_VERSION = '2026-12-26-full-admin';
const mapCache = new Map<CityId, CityVectorMap>();

export async function fetchCityVectorMap(cityId: CityId): Promise<CityVectorMap | null> {
  if (mapCache.has(cityId)) return mapCache.get(cityId)!;
  try {
    const resp = await fetch(`/maps/${cityId}.json?v=${MAP_DATA_VERSION}`);
    if (!resp.ok) return null;
    const data = (await resp.json()) as CityVectorMap;
    mapCache.set(cityId, data);
    return data;
  } catch {
    return null;
  }
}

export async function submitAnonymousSession(
  profile: ParticipantProfile,
  observations: DistanceObservation[],
): Promise<boolean> {
  try {
    const resp = await fetch('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: profile.sessionId,
        cityId: profile.cityId,
        familiarity: profile.familiarity,
        longTermResident: profile.longTermResident,
        transportMode: profile.transportMode,
        observations: observations.map((o) => ({
          landmarkA: o.landmarkA,
          landmarkB: o.landmarkB,
          estimatedKm: o.estimatedKm,
          status: o.status,
          confidence: o.confidence,
          responseTimeMs: o.responseTimeMs,
          questionOrder: o.questionOrder,
        })),
      }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export async function fetchGroupStudy(
  cityId: CityId,
  comparison: string,
  solverMode: SolverMode = 'topology-basin',
): Promise<GroupStudyApiResponse | null> {
  try {
    const resp = await fetch(
      `/api/group/${encodeURIComponent(cityId)}?comparison=${encodeURIComponent(comparison)}&solverMode=${encodeURIComponent(solverMode)}`,
    );
    if (!resp.ok) return null;
    return (await resp.json()) as GroupStudyApiResponse;
  } catch {
    return null;
  }
}
