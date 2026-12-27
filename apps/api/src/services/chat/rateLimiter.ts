export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface ChatRateLimiter {
  check(key: string, nowMs?: number): Promise<RateLimitResult>;
  reset(key?: string): Promise<void>;
}

/**
 * Sliding-window in-memory rate limiter (5 messages per 10 seconds per user).
 * Replaced or backed by Redis sorted-set limiter in Phase 11 for multi-instance scaling.
 */
export class InMemorySlidingWindowRateLimiter implements ChatRateLimiter {
  private readonly buckets = new Map<string, number[]>();

  constructor(
    private readonly maxRequests = 5,
    private readonly windowMs = 10_000
  ) {}

  async check(key: string, nowMs = Date.now()): Promise<RateLimitResult> {
    const cutoff = nowMs - this.windowMs;
    const timestamps = (this.buckets.get(key) ?? []).filter((ts) => ts > cutoff);

    if (timestamps.length >= this.maxRequests) {
      const oldest = timestamps[0] ?? nowMs;
      const retryMs = Math.max(250, oldest + this.windowMs - nowMs);
      this.buckets.set(key, timestamps);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryMs / 1000),
      };
    }

    timestamps.push(nowMs);
    this.buckets.set(key, timestamps);

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - timestamps.length),
      retryAfterSeconds: 0,
    };
  }

  async reset(key?: string): Promise<void> {
    if (key) {
      this.buckets.delete(key);
      return;
    }
    this.buckets.clear();
  }
}

export const defaultChatRateLimiter = new InMemorySlidingWindowRateLimiter(5, 10_000);
