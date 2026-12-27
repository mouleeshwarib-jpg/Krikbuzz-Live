import { ChatModerationStatus } from '@prisma/client';
import type { WsChatEvent } from '@krikbuzz/shared';
import { prisma } from '../../db/prisma.js';
import { HttpError } from '../../middleware/errorHandler.js';
import { wsGateway } from '../ws/wsGateway.js';
import { defaultChatRateLimiter, type ChatRateLimiter } from './rateLimiter.js';
import { moderateChatMessage } from './moderationService.js';

let activeRateLimiter: ChatRateLimiter = defaultChatRateLimiter;
const recentSubmissions = new Map<string, { text: string; timestamp: number }>();
const DUPLICATE_COOLDOWN_MS = 3_000;

export function setChatRateLimiter(limiter: ChatRateLimiter): void {
  activeRateLimiter = limiter;
}

export function resetChatSpamState(): void {
  recentSubmissions.clear();
}

/**
 * Strip ASCII control characters, zero-width characters, and collapse extra whitespace.
 */
export function sanitizeChatText(raw: string): string {
  return raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[\u0000-\u001F\u007F\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function postChatMessage(params: {
  matchId: string;
  user: { id: string; name: string; avatarUrl?: string | null };
  text: string;
}) {
  const { matchId, user } = params;
  const sanitized = sanitizeChatText(params.text);

  if (sanitized.length === 0) {
    throw new HttpError(400, 'EMPTY_MESSAGE', 'Chat message cannot be empty');
  }
  if (sanitized.length > 500) {
    throw new HttpError(400, 'MESSAGE_TOO_LONG', 'Chat message must be 500 characters or fewer');
  }

  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });
  if (!match) {
    throw new HttpError(404, 'MATCH_NOT_FOUND', `Match '${matchId}' was not found`);
  }

  // Per-user rate limit: max 5 messages per 10 seconds
  const rate = await activeRateLimiter.check(`chat:${user.id}`);
  if (!rate.allowed) {
    throw new HttpError(
      429,
      'RATE_LIMIT_EXCEEDED',
      `Too many messages. Please wait ${rate.retryAfterSeconds}s before sending again.`,
      { retryAfterSeconds: rate.retryAfterSeconds }
    );
  }

  // Prevent rapid duplicate spam submissions from the same user
  const spamKey = `${matchId}:${user.id}`;
  const now = Date.now();
  const prev = recentSubmissions.get(spamKey);
  if (prev && prev.text.toLowerCase() === sanitized.toLowerCase() && now - prev.timestamp < DUPLICATE_COOLDOWN_MS) {
    throw new HttpError(429, 'DUPLICATE_MESSAGE', 'Please avoid sending duplicate messages so quickly.');
  }

  // CRITICAL: Moderate BEFORE broadcasting so unsafe content is NEVER sent to fans.
  const moderation = await moderateChatMessage(sanitized);

  if (!moderation.allowed) {
    await prisma.chatMessage.create({
      data: {
        matchId,
        userId: user.id,
        text: sanitized,
        status: ChatModerationStatus.blocked,
        moderationReason: moderation.reason ?? 'Blocked by content moderation',
      },
    });

    throw new HttpError(
      422,
      'MODERATION_BLOCKED',
      moderation.reason ?? 'Message blocked by content moderation'
    );
  }

  recentSubmissions.set(spamKey, { text: sanitized, timestamp: now });

  const saved = await prisma.chatMessage.create({
    data: {
      matchId,
      userId: user.id,
      text: sanitized,
      status: ChatModerationStatus.approved,
    },
    select: {
      id: true,
      text: true,
      createdAt: true,
    },
  });

  const messagePayload: WsChatEvent['message'] = {
    id: saved.id,
    userId: user.id,
    username: user.name,
    avatarUrl: user.avatarUrl ?? null,
    text: saved.text,
    createdAt: saved.createdAt.toISOString(),
  };

  wsGateway.publishEvent(matchId, {
    type: 'chat',
    matchId,
    message: messagePayload,
  });

  return messagePayload;
}

export async function getChatHistory(matchId: string, limit = 50) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });
  if (!match) {
    throw new HttpError(404, 'MATCH_NOT_FOUND', `Match '${matchId}' was not found`);
  }

  const safeLimit = Math.min(200, Math.max(1, Math.floor(limit)));
  const rows = await prisma.chatMessage.findMany({
    where: {
      matchId,
      status: ChatModerationStatus.approved,
    },
    orderBy: { createdAt: 'desc' },
    take: safeLimit,
    include: {
      user: {
        select: {
          id: true,
          name: true,
          avatarUrl: true,
        },
      },
    },
  });

  return rows.reverse().map((r) => ({
    id: r.id,
    userId: r.user.id,
    username: r.user.name,
    avatarUrl: r.user.avatarUrl,
    text: r.text,
    createdAt: r.createdAt.toISOString(),
  }));
}
