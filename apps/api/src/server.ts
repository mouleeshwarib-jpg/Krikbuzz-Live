import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { disconnectPrisma } from './db/prisma.js';
import { ballSimulator } from './services/simulator/ballSimulator.js';
import { wsGateway } from './services/ws/wsGateway.js';
import { scoreCompletedOver } from './services/predictions/predictionService.js';
import { generatePersistAndBroadcastCommentary } from './services/ai/commentaryService.js';
import { redisService } from './services/redis/redisService.js';
import { distributedChatRateLimiter } from './services/redis/redisRateLimiter.js';
import { setChatRateLimiter } from './services/chat/chatService.js';
import { invalidateMatchCache } from './services/cache/matchCache.js';

const app = createApp();
const server = http.createServer(app);

// Attach WebSocket gateway and wire Redis Pub/Sub adapter (auto-falls back if Redis is absent)
wsGateway.attach(server);
redisService.setMessageHandler((matchId, event) => {
  wsGateway.dispatchLocalEvent(matchId, event);
});
setChatRateLimiter(distributedChatRateLimiter);

ballSimulator.onBallPersisted((payload) => {
  // Invalidate short-TTL match cache so scorecard reads stay fresh immediately
  void invalidateMatchCache(payload.event.matchId).catch(() => {});

  // Broadcast ball event immediately — AI commentary MUST never block delivery.
  wsGateway.publishEvent(payload.event.matchId, payload.event);

  void generatePersistAndBroadcastCommentary({
    ballId: payload.ballId,
    matchId: payload.event.matchId,
    seq: payload.event.seq,
    ball: payload.event.ball,
  }).catch((err) => {
    console.error('[AI Commentary] Failed asynchronously:', err);
  });

  if (payload.overCompleted || payload.inningsCompleted) {
    void scoreCompletedOver({
      matchId: payload.event.matchId,
      innings: payload.inningsNumber,
      over: payload.overNumber,
    })
      .then((res) => {
        if (res.scoredCount > 0) {
          wsGateway.publishEvent(payload.event.matchId, {
            type: 'leaderboard',
            matchId: payload.event.matchId,
            innings: payload.inningsNumber,
            over: payload.overNumber,
          });
        }
      })
      .catch((err) => {
        console.error('[Predictions] Failed to score completed over:', err);
      });
  }
});

server.listen(env.PORT, () => {
  console.info(
    `[Krikbuzz API] Server running on http://localhost:${env.PORT} (${env.NODE_ENV})`
  );
  console.info(`[Krikbuzz API] Health check: http://localhost:${env.PORT}/api/health`);
  console.info(`[Krikbuzz API] WebSocket: ws://localhost:${env.PORT}/ws?matchId=demo&since=0`);

  void redisService.connect().then((connected) => {
    if (connected) {
      wsGateway.setExternalPublisher(async (matchId, event) => {
        const sent = await redisService.publishMatchEvent(matchId, event);
        if (!sent) wsGateway.dispatchLocalEvent(matchId, event);
      });
    }
  });

  if (env.SIMULATOR_ENABLED && env.NODE_ENV !== 'test') {
    void ballSimulator
      .start(env.SIMULATOR_MATCH_ID, env.SIMULATOR_INTERVAL_MS)
      .catch((err) => {
        console.error('[Krikbuzz API] Failed to auto-start demo simulator:', err);
      });
  }
});

async function shutdown(signal: string): Promise<void> {
  console.info(`[Krikbuzz API] Received ${signal}, shutting down gracefully...`);
  await ballSimulator.stopAll().catch(() => {});
  await wsGateway.close().catch(() => {});
  await redisService.disconnect().catch(() => {});
  await disconnectPrisma().catch(() => {});
  server.close(() => {
    console.info('[Krikbuzz API] HTTP server closed.');
    process.exit(0);
  });
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
