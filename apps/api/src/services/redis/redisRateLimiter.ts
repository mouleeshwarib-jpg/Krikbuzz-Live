import { randomUUID } from 'node:crypto';
import type { ChatRateLimiter, RateLimitResult } from '../chat/rateLimiter.js';
import { InMemorySlidingWindowRateLimiter } from '../chat/rateLimiter.js';
import { redisService } from './redisService.js';

/**
 * Distributed sliding-window rate limiter backed by Redis sorted sets.
 * Automatically falls back to the in-memory limiter when Redis is unavailable.
 */
export class RedisSlidingWindowRateLimiter implements ChatRateLimiter {
  private readonly fallback: InMemorySlidingWindowRateLimiter;

  constructor(
    private readonly maxRequests = 5,
    private readonly windowMs = 10_000,
    private readonly keyPrefix = 'krikbuzz:rl:'
  ) {
    this.fallback = new InMemorySlidingWindowRateLimiter(maxRequests, windowMs);
  }

  async check(key: string, nowMs = Date.now()): Promise<RateLimitResult> {
    const client = redisService.getClient();
    if (!client) {
      return this.fallback.check(key, nowMs);
    }

    const redisKey = `${this.keyPrefix}${key}`;
    const minScore = nowMs - this.windowMs;
    const member = `${nowMs}:${randomUUID()}`;

    try {
      const pipeline = client.multi();
      pipeline.zremrangebyscore(redisKey, 0, minScore);
      pipeline.zcard(redisKey);
      pipeline.zrange(redisKey, 0, 0, 'WITHSCORES');
      const results = await pipeline.exec();

      const currentCount = Number(results?.[1]?.[1] ?? 0);
      if (currentCount >= this.maxRequests) {
        const oldestTuple = results?.[2]?.[1] as string[] | undefined;
        const oldestScore = Number(oldestTuple?.[1] ?? nowMs);
        const retryMs = Math.max(250, oldestScore + this.windowMs - nowMs);
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.ceil(retryMs / 1000),
        };
      }

      const write = client.multi();
      write.zadd(redisKey, nowMs, member);
      write.pexpire(redisKey, this.windowMs + 1000);
      await write.exec();

      return {
        allowed: true,
        remaining: Math.max(0, this.maxRequests - (currentCount + 1)),
        retryAfterSeconds: 0,
      };
    } catch {
      return this.fallback.check(key, nowMs);
    }
  }

  async reset(key?: string): Promise<void> {
    await this.fallback.reset(key);
    const client = redisService.getClient();
    if (!client || !key) return;
    try {
      await client.del(`${this.keyPrefix}${key}`);
    } catch {
      // Ignore cleanup failure
    }
  }
}

export const distributedChatRateLimiter = new RedisSlidingWindowRateLimiter(5, 10_000);
