import { Redis } from 'ioredis';
import type { WsEvent } from '@krikbuzz/shared';
import { env } from '../../config/env.js';

const CHANNEL_PREFIX = 'krikbuzz:match:';
const CHANNEL_PATTERN = `${CHANNEL_PREFIX}*`;

export type RedisConnectionState = 'disabled' | 'connecting' | 'connected' | 'fallback';

export type PubSubMessageHandler = (matchId: string, event: WsEvent) => void;

class RedisServiceManager {
  private pubClient: Redis | null = null;
  private subClient: Redis | null = null;
  private state: RedisConnectionState = 'disabled';
  private loggedFallback = false;
  private messageHandler: PubSubMessageHandler | null = null;

  getState(): RedisConnectionState {
    return this.state;
  }

  isConnected(): boolean {
    return this.state === 'connected' && this.pubClient !== null;
  }

  getClient(): Redis | null {
    return this.isConnected() ? this.pubClient : null;
  }

  setMessageHandler(handler: PubSubMessageHandler | null): void {
    this.messageHandler = handler;
  }

  async connect(): Promise<boolean> {
    const url = env.REDIS_URL?.trim();
    if (!url || env.NODE_ENV === 'test') {
      this.state = 'disabled';
      return false;
    }

    this.state = 'connecting';
    this.loggedFallback = false;

    const createOpts = {
      lazyConnect: true,
      enableOfflineQueue: false,
      connectTimeout: 2500,
      maxRetriesPerRequest: 1,
      retryStrategy(times: number) {
        if (times > 1) return null; // Fail fast to in-memory fallback when Redis is absent
        return 300;
      },
    };

    const pub = new Redis(url, createOpts);
    const sub = new Redis(url, createOpts);

    const onError = (err: Error) => {
      if (!this.loggedFallback) {
        this.loggedFallback = true;
        console.warn(
          `[Redis] Unavailable (${err.message}). Running with single-instance in-memory fallback.`
        );
      }
      this.state = 'fallback';
    };

    pub.on('error', onError);
    sub.on('error', onError);

    try {
      await Promise.all([pub.connect(), sub.connect()]);
      await sub.psubscribe(CHANNEL_PATTERN);

      sub.on('pmessage', (_pattern: string, channel: string, raw: string) => {
        if (!this.messageHandler) return;
        const matchId = channel.slice(CHANNEL_PREFIX.length);
        try {
          const event = JSON.parse(raw) as WsEvent;
          this.messageHandler(matchId, event);
        } catch {
          // Ignore malformed pub/sub message
        }
      });

      this.pubClient = pub;
      this.subClient = sub;
      this.state = 'connected';
      console.info('[Redis] Connected Pub/Sub adapter on channel pattern', CHANNEL_PATTERN);
      return true;
    } catch {
      this.state = 'fallback';
      pub.disconnect();
      sub.disconnect();
      return false;
    }
  }

  async publishMatchEvent(matchId: string, event: WsEvent): Promise<boolean> {
    if (!this.isConnected() || !this.pubClient) {
      return false;
    }

    try {
      await this.pubClient.publish(`${CHANNEL_PREFIX}${matchId}`, JSON.stringify(event));
      return true;
    } catch {
      this.state = 'fallback';
      return false;
    }
  }

  async disconnect(): Promise<void> {
    const pub = this.pubClient;
    const sub = this.subClient;
    this.pubClient = null;
    this.subClient = null;
    this.state = 'disabled';

    await Promise.all([
      pub?.quit().catch(() => pub.disconnect()),
      sub?.quit().catch(() => sub.disconnect()),
    ]);
  }
}

export const redisService = new RedisServiceManager();
