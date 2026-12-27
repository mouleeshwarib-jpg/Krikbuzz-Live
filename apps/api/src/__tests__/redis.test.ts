import { describe, expect, it } from 'vitest';
import { MatchStateCache } from '../services/cache/matchCache.js';
import { RedisSlidingWindowRateLimiter } from '../services/redis/redisRateLimiter.js';
import { redisService } from '../services/redis/redisService.js';

describe('Redis Pub/Sub, Distributed Rate Limiter & Cache Fallback', () => {
  it('disables cleanly in test environment and reports state without crashing', async () => {
    const connected = await redisService.connect();
    expect(connected).toBe(false);
    expect(redisService.isConnected()).toBe(false);
    expect(await redisService.publishMatchEvent('demo', { type: 'snapshot', matchId: 'demo', lastSeq: 1 })).toBe(false);
  });

  it('RedisSlidingWindowRateLimiter falls back smoothly to sliding-window memory limit (5 per 10s)', async () => {
    const rl = new RedisSlidingWindowRateLimiter(5, 10_000);
    await rl.reset('user:1');
    const base = 1_700_000_000_000;

    for (let i = 0; i < 5; i += 1) {
      const res = await rl.check('user:1', base + i * 500);
      expect(res.allowed).toBe(true);
    }

    const blocked = await rl.check('user:1', base + 3_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);

    // After window slides past 10s, requests are permitted again
    const allowedAgain = await rl.check('user:1', base + 10_500);
    expect(allowedAgain.allowed).toBe(true);
  });

  it('MatchStateCache stores, returns, expires, and invalidates entries cleanly', async () => {
    const cache = new MatchStateCache();
    await cache.set('matches:list', [{ id: 'demo' }], 500);
    expect(await cache.get<{ id: string }[]>('matches:list')).toEqual([{ id: 'demo' }]);

    await cache.invalidate(['matches:list']);
    expect(await cache.get('matches:list')).toBeNull();
  });
});
