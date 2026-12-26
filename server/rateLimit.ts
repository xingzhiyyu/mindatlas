export interface RateLimitRule {
  windowMs: number;
  maxRequests: number;
}

export interface RateLimitCheck {
  allowed: boolean;
  retryAfterSec: number;
  remaining: number;
}

/**
 * Lightweight sliding-window in-memory rate limiter for anonymous research submissions.
 * Enforces multiple windows simultaneously (e.g. burst 10-min limit + hourly cap)
 * without external Redis/storage dependencies.
 */
export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly rules: RateLimitRule[];
  private readonly maxWindowMs: number;

  constructor(rules: RateLimitRule[]) {
    this.rules = rules;
    this.maxWindowMs = Math.max(...rules.map((r) => r.windowMs), 60_000);
  }

  check(key: string, now = Date.now()): RateLimitCheck {
    const prev = this.hits.get(key) ?? [];
    const pruned = prev.filter((ts) => now - ts < this.maxWindowMs);

    let minRemaining = Infinity;
    for (const rule of this.rules) {
      const inWindow = pruned.filter((ts) => now - ts < rule.windowMs);
      if (inWindow.length >= rule.maxRequests) {
        const oldest = inWindow[0];
        const retryAfterSec = Math.max(1, Math.ceil((rule.windowMs - (now - oldest)) / 1000));
        this.hits.set(key, pruned);
        return { allowed: false, retryAfterSec, remaining: 0 };
      }
      minRemaining = Math.min(minRemaining, rule.maxRequests - inWindow.length - 1);
    }

    pruned.push(now);
    this.hits.set(key, pruned);

    // Opportunistic memory cleanup if many distinct IPs accumulate
    if (this.hits.size > 4000) {
      for (const [k, list] of this.hits.entries()) {
        if (list.length === 0 || now - list[list.length - 1] >= this.maxWindowMs) {
          this.hits.delete(k);
        }
      }
    }

    return {
      allowed: true,
      retryAfterSec: 0,
      remaining: Number.isFinite(minRemaining) ? Math.max(0, minRemaining) : 0,
    };
  }
}

const VALID_OBS_STATUS = new Set(['answered', 'unknown_a', 'unknown_b', 'unknown_both', 'no_idea']);

export function validateSessionObservations(
  observations: unknown,
  validLandmarkIds: Set<string>,
): { ok: true } | { ok: false; error: string } {
  if (!Array.isArray(observations) || observations.length === 0) {
    return { ok: false, error: 'observations array is required' };
  }
  if (observations.length > 250) {
    return { ok: false, error: 'Too many observations in one session (max 250)' };
  }
  for (let i = 0; i < observations.length; i++) {
    const o = observations[i] as Record<string, unknown> | null;
    if (!o || typeof o !== 'object') {
      return { ok: false, error: `Invalid observation at index ${i}` };
    }
    if (
      typeof o.landmarkA !== 'string' ||
      typeof o.landmarkB !== 'string' ||
      o.landmarkA === o.landmarkB ||
      !validLandmarkIds.has(o.landmarkA) ||
      !validLandmarkIds.has(o.landmarkB)
    ) {
      return { ok: false, error: `Invalid landmark pair at index ${i}` };
    }
    if (typeof o.status !== 'string' || !VALID_OBS_STATUS.has(o.status)) {
      return { ok: false, error: `Invalid status at index ${i}` };
    }
    if (o.status === 'answered') {
      if (
        typeof o.estimatedKm !== 'number' ||
        !Number.isFinite(o.estimatedKm) ||
        o.estimatedKm <= 0 ||
        o.estimatedKm > 500
      ) {
        return { ok: false, error: `Invalid estimatedKm at index ${i}` };
      }
    } else if (o.estimatedKm !== null && o.estimatedKm !== undefined) {
      return { ok: false, error: `Unexpected estimatedKm for non-answered observation at index ${i}` };
    }
  }
  return { ok: true };
}
