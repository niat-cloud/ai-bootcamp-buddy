// A sliding-window rate limit kept in memory.
// On Vercel each server instance has its own memory, so this is a first line of defence, not an
// exact count. Phase 2 moves the counters to Vercel KV so every instance shares them.
// Two limits use it: a short burst limit per IP and per device, and a daily cap per device.

const hits = new Map<string, number[]>();

export const DAY_MS = 24 * 60 * 60_000;

export function rateLimitConfig() {
  const max = Number(process.env.RATE_LIMIT_MAX) || 30;
  const windowMin = Number(process.env.RATE_LIMIT_WINDOW_MINUTES) || 10;
  return { max, windowMs: windowMin * 60_000 };
}

export interface Limit {
  key: string;
  max: number;
  windowMs: number;
}

/**
 * Checks every limit; if all pass, counts this request against each of them.
 * Returns the limit that is full (with the seconds to wait), or null if the request may go ahead.
 */
export function checkLimits(limits: Limit[], now = Date.now()): { limit: Limit; retryAfter: number } | null {
  let blocked: { limit: Limit; retryAfter: number } | null = null;
  const fresh: [string, number[]][] = [];
  for (const limit of limits) {
    const recent = (hits.get(limit.key) ?? []).filter((t) => now - t < limit.windowMs);
    if (recent.length >= limit.max) {
      const retryAfter = Math.ceil((recent[0] + limit.windowMs - now) / 1000);
      if (!blocked || retryAfter > blocked.retryAfter) blocked = { limit, retryAfter };
    }
    fresh.push([limit.key, recent]);
  }
  if (blocked) return blocked;
  for (const [key, recent] of fresh) {
    recent.push(now);
    hits.set(key, recent);
  }
  // Keep the map from growing without limit: drop keys with nothing in the last day.
  if (hits.size > 5000) {
    for (const [key, times] of hits) {
      if (times.every((t) => now - t >= DAY_MS)) hits.delete(key);
    }
  }
  return null;
}
