// A sliding-window rate limit kept in memory.
// On Vercel each server instance has its own memory, so this is a first line of defence, not an
// exact count. Phase 2 moves the counters to Vercel KV so every instance shares them.

const hits = new Map<string, number[]>();

export function rateLimitConfig() {
  const max = Number(process.env.RATE_LIMIT_MAX) || 30;
  const windowMin = Number(process.env.RATE_LIMIT_WINDOW_MINUTES) || 10;
  return { max, windowMs: windowMin * 60_000 };
}

/** Returns the seconds to wait if any key is over the limit, or 0 if the request may go ahead. */
export function checkRateLimit(keys: string[], now = Date.now()): number {
  const { max, windowMs } = rateLimitConfig();
  let retryAfter = 0;
  const fresh: [string, number[]][] = [];
  for (const key of keys) {
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= max) retryAfter = Math.max(retryAfter, Math.ceil((recent[0] + windowMs - now) / 1000));
    fresh.push([key, recent]);
  }
  if (retryAfter > 0) return retryAfter;
  for (const [key, recent] of fresh) {
    recent.push(now);
    hits.set(key, recent);
  }
  // Keep the map from growing without limit.
  if (hits.size > 5000) {
    for (const [key, times] of hits) {
      if (times.every((t) => now - t >= windowMs)) hits.delete(key);
    }
  }
  return retryAfter;
}
