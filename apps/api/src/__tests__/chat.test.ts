import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatModerationStatus } from '@prisma/client';

const state = vi.hoisted(() => ({
  messages: [] as {
    id: string;
    matchId: string;
    userId: string;
    text: string;
    status: ChatModerationStatus;
    moderationReason: string | null;
    createdAt: Date;
  }[],
  broadcasts: [] as { matchId: string; event: unknown }[],
}));

vi.mock('../db/prisma.js', () => {
  const users = new Map([
    ['u1', { id: 'u1', name: 'Arjun', email: 'arjun@krikbuzz.live', role: 'fan', avatarUrl: null }],
  ]);

  return {
    prisma: {
      user: {
        findUnique: vi.fn(async ({ where }: { where: { id?: string } }) =>
          where.id ? (users.get(where.id) ?? null) : null
        ),
      },
      match: {
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
          where.id === 'demo' ? { id: 'demo' } : null
        ),
      },
      chatMessage: {
        create: vi.fn(async ({ data }: {
          data: {
            matchId: string;
            userId: string;
            text: string;
            status: ChatModerationStatus;
            moderationReason?: string;
          };
        }) => {
          const row = {
            id: `msg_${state.messages.length + 1}`,
            matchId: data.matchId,
            userId: data.userId,
            text: data.text,
            status: data.status,
            moderationReason: data.moderationReason ?? null,
            createdAt: new Date(),
          };
          state.messages.push(row);
          return row;
        }),
        findMany: vi.fn(async ({ where }: { where: { matchId: string; status: ChatModerationStatus } }) =>
          state.messages
            .filter((m) => m.matchId === where.matchId && m.status === where.status)
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
            .map((m) => ({
              ...m,
              user: users.get(m.userId)!,
            }))
        ),
      },
    },
  };
});

vi.mock('../services/ws/wsGateway.js', () => ({
  wsGateway: {
    publishEvent: vi.fn((matchId: string, event: unknown) => {
      state.broadcasts.push({ matchId, event });
    }),
  },
}));

import { createApp } from '../app.js';
import { signAccessToken } from '../services/auth/authService.js';
import { defaultChatRateLimiter } from '../services/chat/rateLimiter.js';
import { resetChatSpamState, sanitizeChatText } from '../services/chat/chatService.js';

describe('Fan Chat, Rate Limiting & Moderation (M5)', () => {
  const app = createApp();
  const token = signAccessToken({ id: 'u1', email: 'arjun@krikbuzz.live', role: 'fan' });

  beforeEach(async () => {
    state.messages = [];
    state.broadcasts = [];
    await defaultChatRateLimiter.reset();
    resetChatSpamState();
  });

  it('sanitizes control characters and extra whitespace', () => {
    expect(sanitizeChatText('  India\u200B   will\nwin!\u0007  ')).toBe('India will win!');
  });

  it('requires login and rejects empty messages', async () => {
    const unauth = await request(app).post('/api/matches/demo/chat').send({ text: 'Hello!' });
    expect(unauth.status).toBe(401);

    const empty = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: '   ' });
    expect(empty.status).toBe(400);
  });

  it('persists and broadcasts approved messages', async () => {
    const res = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'India will win today!' });

    expect(res.status).toBe(201);
    expect(res.body.message).toMatchObject({
      userId: 'u1',
      username: 'Arjun',
      text: 'India will win today!',
    });
    expect(state.broadcasts).toHaveLength(1);
    expect(state.broadcasts[0]).toMatchObject({
      matchId: 'demo',
      event: { type: 'chat', matchId: 'demo' },
    });
  });

  it('blocks abusive content with HTTP 422, audits it, does NOT broadcast, and hides from public history', async () => {
    const blocked = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'You are a fucking idiot' });

    expect(blocked.status).toBe(422);
    expect(blocked.body.error).toBe('MODERATION_BLOCKED');
    expect(state.broadcasts).toHaveLength(0);
    expect(state.messages).toHaveLength(1);
    expect(state.messages[0]!.status).toBe('blocked');

    const history = await request(app).get('/api/matches/demo/chat');
    expect(history.status).toBe(200);
    expect(history.body.messages).toHaveLength(0);
  });

  it('enforces per-user rate limit (max 5 messages per 10s -> HTTP 429)', async () => {
    for (let i = 1; i <= 5; i += 1) {
      const ok = await request(app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${token}`)
        .send({ text: `Great shot number ${i}!` });
      expect(ok.status).toBe(201);
    }

    const limited = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Sixth message too soon!' });

    expect(limited.status).toBe(429);
    expect(limited.body.error).toBe('RATE_LIMIT_EXCEEDED');
    expect(limited.headers['retry-after']).toBeDefined();
    expect(state.broadcasts).toHaveLength(5);
  });
});
