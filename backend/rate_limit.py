"""Lightweight in-memory sliding-window rate limiter for FastAPI."""

from __future__ import annotations

import math
import time
from dataclasses import dataclass


@dataclass(frozen=True)
class RateLimitRule:
    window_sec: float
    max_requests: int


@dataclass(frozen=True)
class RateLimitCheck:
    allowed: bool
    retry_after_sec: int
    remaining: int


class SlidingWindowRateLimiter:
    def __init__(self, rules: list[RateLimitRule]) -> None:
        self._rules = rules
        self._max_window = max((r.window_sec for r in rules), default=60.0)
        self._hits: dict[str, list[float]] = {}

    def check(self, key: str, now: float | None = None) -> RateLimitCheck:
        ts = time.time() if now is None else now
        prev = self._hits.get(key, [])
        pruned = [t for t in prev if ts - t < self._max_window]

        min_remaining = 10**9
        for rule in self._rules:
            in_win = [t for t in pruned if ts - t < rule.window_sec]
            if len(in_win) >= rule.max_requests:
                oldest = in_win[0]
                retry_after = max(1, math.ceil(rule.window_sec - (ts - oldest)))
                self._hits[key] = pruned
                return RateLimitCheck(allowed=False, retry_after_sec=retry_after, remaining=0)
            min_remaining = min(min_remaining, rule.max_requests - len(in_win) - 1)

        pruned.append(ts)
        self._hits[key] = pruned

        if len(self._hits) > 4000:
            stale = [k for k, vals in self._hits.items() if not vals or ts - vals[-1] >= self._max_window]
            for k in stale:
                del self._hits[k]

        return RateLimitCheck(allowed=True, retry_after_sec=0, remaining=max(0, min_remaining))
