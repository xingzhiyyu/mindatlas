import { describe, expect, it } from 'vitest';
import { getCityCounts, getDb, listSessionsForCity, saveAnonymousSession } from '../server/db';
import { SlidingWindowRateLimiter, validateSessionObservations } from '../server/rateLimit';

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

  it('enforces sliding-window IP rate limits and validates observations', () => {
    const limiter = new SlidingWindowRateLimiter([{ windowMs: 60_000, maxRequests: 2 }]);
    expect(limiter.check('1.2.3.4', 1000).allowed).toBe(true);
    expect(limiter.check('1.2.3.4', 2000).allowed).toBe(true);
    const blocked = limiter.check('1.2.3.4', 3000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
    // Different IP is unaffected; original IP resets after window
    expect(limiter.check('5.6.7.8', 3000).allowed).toBe(true);
    expect(limiter.check('1.2.3.4', 65_000).allowed).toBe(true);

    const validIds = new Set(['central', 'mong-kok']);
    expect(
      validateSessionObservations(
        [{ landmarkA: 'central', landmarkB: 'mong-kok', estimatedKm: 4.5, status: 'answered' }],
        validIds,
      ).ok,
    ).toBe(true);
    expect(
      validateSessionObservations(
        [{ landmarkA: 'central', landmarkB: 'central', estimatedKm: 4.5, status: 'answered' }],
        validIds,
      ).ok,
    ).toBe(false);
    expect(
      validateSessionObservations(
        [{ landmarkA: 'central', landmarkB: 'mong-kok', estimatedKm: 9999, status: 'answered' }],
        validIds,
      ).ok,
    ).toBe(false);
  });
});
