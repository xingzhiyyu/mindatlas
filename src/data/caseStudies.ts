import type { DistanceObservation, ParticipantProfile } from '../types';

/**
 * Required reproducible Hong Kong non-metric test case:
 *   Mong Kok – Central: 7 km
 *   Mong Kok – Taikoo: 8 km
 *   Central – Taikoo: 6 km
 *   Mong Kok – Tsim Sha Tsui: 2 km
 *   Tsim Sha Tsui – Central: 4 km
 *   Tsim Sha Tsui – Taikoo: 5 km
 *
 * Violates the triangle inequality on (Mong Kok, Tsim Sha Tsui, Central):
 *   2 + 4 = 6 < 7  (excess = 1 km)
 * Also violates (Mong Kok, Tsim Sha Tsui, Taikoo):
 *   2 + 5 = 7 < 8  (excess = 1 km)
 */
export const HK_NON_METRIC_CASE_OBSERVATIONS: DistanceObservation[] = [
  {
    id: 'hk-case-1',
    landmarkA: 'mong-kok',
    landmarkB: 'central',
    estimatedKm: 7,
    status: 'answered',
    confidence: 2,
    responseTimeMs: 4200,
    questionOrder: 1,
    timestamp: 1700000001000,
  },
  {
    id: 'hk-case-2',
    landmarkA: 'mong-kok',
    landmarkB: 'taikoo',
    estimatedKm: 8,
    status: 'answered',
    confidence: 2,
    responseTimeMs: 5100,
    questionOrder: 2,
    timestamp: 1700000002000,
  },
  {
    id: 'hk-case-3',
    landmarkA: 'central',
    landmarkB: 'taikoo',
    estimatedKm: 6,
    status: 'answered',
    confidence: 2,
    responseTimeMs: 3900,
    questionOrder: 3,
    timestamp: 1700000003000,
  },
  {
    id: 'hk-case-4',
    landmarkA: 'mong-kok',
    landmarkB: 'tsim-sha-tsui',
    estimatedKm: 2,
    status: 'answered',
    confidence: 3,
    responseTimeMs: 2800,
    questionOrder: 4,
    timestamp: 1700000004000,
  },
  {
    id: 'hk-case-5',
    landmarkA: 'tsim-sha-tsui',
    landmarkB: 'central',
    estimatedKm: 4,
    status: 'answered',
    confidence: 2,
    responseTimeMs: 3600,
    questionOrder: 5,
    timestamp: 1700000005000,
  },
  {
    id: 'hk-case-6',
    landmarkA: 'tsim-sha-tsui',
    landmarkB: 'taikoo',
    estimatedKm: 5,
    status: 'answered',
    confidence: 2,
    responseTimeMs: 4400,
    questionOrder: 6,
    timestamp: 1700000006000,
  },
];

export const HK_NON_METRIC_CASE_PROFILE: ParticipantProfile = {
  sessionId: 'case-study-hk-non-metric',
  cityId: 'hong-kong',
  familiarity: 'familiar',
  longTermResident: false,
  transportMode: 'transit',
};
