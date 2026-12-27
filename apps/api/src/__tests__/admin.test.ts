import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../db/prisma.js', () => {
  const users = new Map([
    ['fan_1', { id: 'fan_1', name: 'Fan', email: 'fan@example.com', role: 'fan', avatarUrl: null, createdAt: new Date() }],
    ['admin_1', { id: 'admin_1', name: 'Admin', email: 'admin@example.com', role: 'admin', avatarUrl: null, createdAt: new Date() }],
  ]);
  return {
    prisma: {
      user: {
        findUnique: vi.fn(async ({ where }: { where: { id?: string } }) =>
          where.id ? (users.get(where.id) ?? null) : null
        ),
        count: vi.fn(async () => 2),
        findMany: vi.fn(async () => [...users.values()]),
      },
      match: {
        findMany: vi.fn(async () => [
          { id: 'demo', title: 'IND vs AUS', format: 'T20', status: 'live', currentInnings: 1, lastSeq: 12, startTime: new Date() },
        ]),
      },
      simulatorState: { findMany: vi.fn(async () => []) },
      chatMessage: {
        count: vi.fn(async () => 1),
        findMany: vi.fn(async () => []),
      },
      prediction: { count: vi.fn(async () => 0) },
      aICommentary: { count: vi.fn(async () => 0) },
      adminAction: { findMany: vi.fn(async () => []) },
    },
  };
});

import { createApp } from '../app.js';
import { signAccessToken } from '../services/auth/authService.js';

describe('Admin Monitoring API', () => {
  const app = createApp();

  it('blocks unauthenticated (401) and fan users (403) from /api/admin/*', async () => {
    const unauth = await request(app).get('/api/admin/overview');
    expect(unauth.status).toBe(401);

    const fanToken = signAccessToken({ id: 'fan_1', email: 'fan@example.com', role: 'fan' });
    const fanRes = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(fanRes.status).toBe(403);

    const fanUsers = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(fanUsers.status).toBe(403);
  });

  it('returns monitoring overview and safe user list (no passwordHash) for admins', async () => {
    const adminToken = signAccessToken({ id: 'admin_1', email: 'admin@example.com', role: 'admin' });
    const ov = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(ov.status).toBe(200);
    expect(ov.body).toHaveProperty('serverHealth');
    expect(ov.body).toHaveProperty('aiStatus');
    expect(ov.body).toHaveProperty('websocket');
    expect(ov.body).toHaveProperty('moderation');
    expect(ov.body).toHaveProperty('predictions');

    const users = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(users.status).toBe(200);
    expect(users.body.users).toHaveLength(2);
    expect(users.body.users[0].passwordHash).toBeUndefined();
  });
});
