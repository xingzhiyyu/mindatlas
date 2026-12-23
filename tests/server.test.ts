import { describe, expect, it } from 'vitest';
import { getCityCounts, getDb, listSessionsForCity, saveAnonymousSession } from '../server/db';

describe('SQLite anonymous session storage', () => {
  it('saves, updates, and lists anonymous cognitive cartography sessions', () => {
    const db = getDb(':memory:');

    saveAnonymousSession(db, {
      sessionId: 'anon-test-001',
      cityId: 'hong-kong',
      familiarity: 'local',
      longTermResident: true,
      transportMode: 'transit',
      observations: [
        {
          landmarkA: 'central',
          landmarkB: 'mong-kok',
          estimatedKm: 6.5,
          status: 'answered',
          confidence: 3,
          responseTimeMs: 3200,
          questionOrder: 1,
        },
        {
          landmarkA: 'central',
          landmarkB: 'sai-kung',
          estimatedKm: null,
          status: 'unknown_b',
          confidence: 1,
          responseTimeMs: 1900,
          questionOrder: 2,
        },
      ],
    });

    const listed = listSessionsForCity(db, 'hong-kong');
    expect(listed.length).toBe(1);
    expect(listed[0].sessionId).toBe('anon-test-001');
    expect(listed[0].longTermResident).toBe(true);
    expect(listed[0].observations.length).toBe(2);
    expect(listed[0].observations[0].estimatedKm).toBe(6.5);
    expect(listed[0].observations[1].status).toBe('unknown_b');

    // Upsert with an additional observation (continue-answering flow)
    saveAnonymousSession(db, {
      sessionId: 'anon-test-001',
      cityId: 'hong-kong',
      familiarity: 'local',
      longTermResident: true,
      transportMode: 'transit',
      observations: [
        {
          landmarkA: 'central',
          landmarkB: 'mong-kok',
          estimatedKm: 6.5,
          status: 'answered',
          confidence: 3,
          responseTimeMs: 3200,
          questionOrder: 1,
        },
        {
          landmarkA: 'central',
          landmarkB: 'taikoo',
          estimatedKm: 6.0,
          status: 'answered',
          confidence: 2,
          responseTimeMs: 2500,
          questionOrder: 2,
        },
        {
          landmarkA: 'tsim-sha-tsui',
          landmarkB: 'mong-kok',
          estimatedKm: 2.2,
          status: 'answered',
          confidence: 3,
          responseTimeMs: 1800,
          questionOrder: 3,
        },
      ],
    });

    const updated = listSessionsForCity(db, 'hong-kong');
    expect(updated.length).toBe(1);
    expect(updated[0].observations.length).toBe(3);
    expect(getCityCounts(db)['hong-kong']).toBe(1);
  });
});
