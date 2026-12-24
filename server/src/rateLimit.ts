interface Bucket {
  count: number;
  resetAt: number;
}

// shortcut: in-memory fixed-window rate limiter, upgrade to Redis if running multiple instances
export class RateLimiter {
  private buckets = new Map<string, Bucket>();
  private lastCleanup = 0;

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
  ) {}

  allow(key: string, nowMs: number = Date.now()): boolean {
    if (nowMs - this.lastCleanup > this.windowMs) {
      for (const [k, b] of this.buckets) {
        if (b.resetAt <= nowMs) this.buckets.delete(k);
      }
      this.lastCleanup = nowMs;
    }

    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= nowMs) {
      this.buckets.set(key, { count: 1, resetAt: nowMs + this.windowMs });
      return true;
    }

    if (existing.count >= this.maxRequests) {
      return false;
    }
    existing.count += 1;
    return true;
  }
}
