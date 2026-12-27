import { redisService } from '../redis/redisService.js';

interface LocalCacheEntry {
  value: string;
  expiresAt: number;
}

const DEFAULT_TTL_MS = 2_000;
const KEY_PREFIX = 'krikbuzz:cache:';

/**
 * Short-TTL match state cache (Redis when available, in-memory fallback otherwise).
 * Dramatically cuts repeated database load when 50+ to 100k fans poll scorecards.
 */
export class MatchStateCache {
  private readonly local = new Map<string, LocalCacheEntry>();

  async get<T>(key: string): Promise<T | null> {
    const client = redisService.getClient();
    if (client) {
      try {
        const raw = await client.get(`${KEY_PREFIX}${key}`);
        if (raw) return JSON.parse(raw) as T;
      } catch {
        // Fall through to local cache
      }
    }

    const entry = this.local.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.local.delete(key);
      return null;
    }
    try {
      return JSON.parse(entry.value) as T;
    } catch {
      return null;
    }
  }

  async set<T>(key: string, value: T, ttlMs = DEFAULT_TTL_MS): Promise<void> {
    const serialized = JSON.stringify(value);
    this.local.set(key, {
      value: serialized,
      expiresAt: Date.now() + ttlMs,
    });

    const client = redisService.getClient();
    if (client) {
      try {
        await client.set(`${KEY_PREFIX}${key}`, serialized, 'PX', ttlMs);
      } catch {
        // Local cache still active
      }
    }
  }

  async invalidate(keys: string[]): Promise<void> {
    for (const k of keys) {
      this.local.delete(k);
    }
    const client = redisService.getClient();
    if (client && keys.length > 0) {
      try {
        await client.del(...keys.map((k) => `${KEY_PREFIX}${k}`));
      } catch {
        // Ignore
      }
    }
  }

  async clear(): Promise<void> {
    this.local.clear();
  }
}

export const matchCache = new MatchStateCache();

export function invalidateMatchCache(matchId: string): Promise<void> {
  return matchCache.invalidate(['matches:list', `match:details:${matchId}`]);
}
