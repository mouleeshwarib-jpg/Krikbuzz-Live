import { Router } from 'express';
import { ChatModerationStatus, CommentarySource } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { env } from '../config/env.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { isGeminiConfigured } from '../services/ai/geminiClient.js';
import { ballSimulator } from '../services/simulator/ballSimulator.js';
import { wsGateway } from '../services/ws/wsGateway.js';
import { redisService } from '../services/redis/redisService.js';

export const adminRouter = Router();

// Every admin route requires server-verified admin role (fans receive HTTP 403).
adminRouter.use(requireAuth, requireRole('admin'));

// GET /api/admin/overview
adminRouter.get('/overview', async (_req, res, next) => {
  try {
    const [
      usersCount,
      matches,
      simStates,
      approvedChats,
      blockedChats,
      totalPredictions,
      scoredPredictions,
      correctPredictions,
      aiCommentaryCount,
      fallbackCommentaryCount,
      recentActions,
      recentBlocked,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.match.findMany({
        orderBy: [{ status: 'asc' }, { startTime: 'desc' }],
        select: {
          id: true,
          title: true,
          format: true,
          status: true,
          currentInnings: true,
          lastSeq: true,
          startTime: true,
        },
      }),
      prisma.simulatorState.findMany({
        orderBy: { matchId: 'asc' },
      }),
      prisma.chatMessage.count({ where: { status: ChatModerationStatus.approved } }),
      prisma.chatMessage.count({ where: { status: ChatModerationStatus.blocked } }),
      prisma.prediction.count(),
      prisma.prediction.count({ where: { scoredAt: { not: null } } }),
      prisma.prediction.count({ where: { isCorrect: true } }),
      prisma.aICommentary.count({ where: { source: CommentarySource.ai } }),
      prisma.aICommentary.count({ where: { source: CommentarySource.fallback } }),
      prisma.adminAction.findMany({
        orderBy: { createdAt: 'desc' },
        take: 15,
        include: {
          admin: { select: { name: true, email: true } },
        },
      }),
      prisma.chatMessage.findMany({
        where: { status: ChatModerationStatus.blocked },
        orderBy: { createdAt: 'desc' },
        take: 20,
        include: {
          user: { select: { id: true, name: true, email: true } },
        },
      }),
    ]);

    const mem = process.memoryUsage();
    const wsStats = wsGateway.getStats();

    res.status(200).json({
      serverHealth: {
        status: 'ok',
        nodeEnv: env.NODE_ENV,
        nodeVersion: process.version,
        uptimeSeconds: Math.round(process.uptime()),
        memoryRssMb: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
        heapUsedMb: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
        database: 'connected',
        redisConfigured: Boolean(env.REDIS_URL && env.REDIS_URL.trim().length > 0),
        redisStatus: redisService.getState(),
      },
      aiStatus: {
        geminiConfigured: isGeminiConfigured(),
        model: env.GEMINI_MODEL,
        mode: isGeminiConfigured() ? 'gemini+fallback' : 'deterministic-fallback',
        aiCommentaryCount,
        fallbackCommentaryCount,
        totalCommentaryCount: aiCommentaryCount + fallbackCommentaryCount,
      },
      websocket: wsStats,
      simulators: simStates.map((s) => ({
        matchId: s.matchId,
        isRunning: s.isRunning,
        locallyRunning: ballSimulator.isLocallyRunning(s.matchId),
        lockOwner: s.lockOwner,
        lockExpiresAt: s.lockExpiresAt?.toISOString() ?? null,
        intervalMs: s.intervalMs,
        lastTickAt: s.lastTickAt?.toISOString() ?? null,
        totalBallsSimulated: s.totalBallsSimulated,
      })),
      counts: {
        users: usersCount,
        matches: matches.length,
        liveMatches: matches.filter((m) => m.status === 'live').length,
      },
      moderation: {
        approvedCount: approvedChats,
        blockedCount: blockedChats,
        recentBlocked: recentBlocked.map((m) => ({
          id: m.id,
          matchId: m.matchId,
          text: m.text,
          reason: m.moderationReason,
          username: m.user.name,
          userEmail: m.user.email,
          createdAt: m.createdAt.toISOString(),
        })),
      },
      predictions: {
        total: totalPredictions,
        scored: scoredPredictions,
        pending: totalPredictions - scoredPredictions,
        correct: correctPredictions,
        accuracyPercentage:
          scoredPredictions > 0
            ? Math.round((correctPredictions * 10000) / scoredPredictions) / 100
            : 0,
      },
      matches: matches.map((m) => ({
        ...m,
        startTime: m.startTime.toISOString(),
      })),
      recentActions: recentActions.map((a) => ({
        id: a.id,
        action: a.action,
        matchId: a.matchId,
        adminName: a.admin.name,
        adminEmail: a.admin.email,
        details: a.details,
        createdAt: a.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/users
adminRouter.get('/users', async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatarUrl: true,
        createdAt: true,
      },
    });

    res.status(200).json({
      users: users.map((u) => ({
        ...u,
        createdAt: u.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});
