import http from 'node:http';
import request from 'supertest';
import WebSocket from 'ws';
import { describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  users: new Map([
    ['u_fan', { id: 'u_fan', name: 'Fan User', email: 'fan@contract.test', role: 'fan', passwordHash: '', avatarUrl: null }],
    ['u_admin', { id: 'u_admin', name: 'Admin User', email: 'admin@contract.test', role: 'admin', passwordHash: '', avatarUrl: null }],
  ]),
}));

vi.mock('../db/prisma.js', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(async ({ where }: { where: { id?: string; email?: string } }) => {
        if (where.id) return state.users.get(where.id) ?? null;
        if (where.email) {
          for (const u of state.users.values()) {
            if (u.email === where.email) return u;
          }
        }
        return null;
      }),
      create: vi.fn(async ({ data }: { data: { name: string; email: string; passwordHash: string; role: 'fan' } }) => {
        const u = { id: `u_${state.users.size + 1}`, ...data, avatarUrl: null };
        state.users.set(u.id, u);
        return u;
      }),
    },
    match: {
      findMany: vi.fn(async () => []),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
        where.id === 'demo'
          ? {
              id: 'demo',
              title: 'IND vs AUS',
              venue: 'Wankhede Stadium, Mumbai',
              status: 'live',
              resultText: null,
              currentInnings: 1,
              oversPerInnings: 20,
              target: null,
              teamA: { name: 'India' },
              teamB: { name: 'Australia' },
              innings: [],
            }
          : null
      ),
    },
    innings: { findUnique: vi.fn(async () => null) },
    ball: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
    },
    prediction: {
      create: vi.fn(async ({ data }: { data: { userId: string; matchId: string; innings: number; over: number; bucket: string } }) => ({
        id: 'pred_contract_1',
        ...data,
        pointsAwarded: null,
        isCorrect: null,
        createdAt: new Date(),
      })),
    },
    leaderboardEntry: { findMany: vi.fn(async () => []) },
    chatMessage: {
      create: vi.fn(async ({ data }: { data: { text: string } }) => ({
        id: 'msg_contract_1',
        text: data.text,
        createdAt: new Date(),
      })),
    },
    adminAction: { create: vi.fn(async () => ({})) },
  },
}));

vi.mock('../services/simulator/ballSimulator.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../services/simulator/ballSimulator.js')>();
  return {
    ...original,
    ballSimulator: {
      start: vi.fn(async () => ({ started: true, alreadyRunning: false })),
      stop: vi.fn(async () => ({ stopped: true })),
      tick: vi.fn(async () => null),
      isLocallyRunning: vi.fn(() => true),
      stopAll: vi.fn(async () => {}),
    },
  };
});

import { createApp } from '../app.js';
import { MatchWebSocketGateway } from '../services/ws/wsGateway.js';

describe('Full API Contract & 50-Client Load Smoke Test (Section 15 & 18)', () => {
  const app = createApp();

  it('satisfies every required HTTP endpoint in the exact API contract', async () => {
    // 1. GET /api/health
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body).toEqual({ status: 'ok' });

    // 2. POST /api/auth/signup
    const signup = await request(app).post('/api/auth/signup').send({
      email: 'contract-new@example.com',
      password: 'password123',
      name: 'Contract Fan',
    });
    expect(signup.status).toBe(201);
    expect(typeof signup.body.token).toBe('string');
    expect(signup.body.user).toMatchObject({
      email: 'contract-new@example.com',
      name: 'Contract Fan',
      role: 'fan',
    });
    const fanToken = signup.body.token as string;

    // 3. POST /api/auth/login
    const login = await request(app).post('/api/auth/login').send({
      email: 'contract-new@example.com',
      password: 'password123',
    });
    expect(login.status).toBe(200);
    expect(typeof login.body.token).toBe('string');

    // 4. GET /api/matches
    const matches = await request(app).get('/api/matches');
    expect(matches.status).toBe(200);
    expect(Array.isArray(matches.body.matches)).toBe(true);

    // 5. GET /api/matches/:id/balls?since=0
    const balls = await request(app).get('/api/matches/demo/balls?since=0');
    expect(balls.status).toBe(200);
    expect(Array.isArray(balls.body.balls)).toBe(true);

    // 6. POST /api/matches/:id/predictions
    const pred = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(pred.status).toBe(201);

    // 7. GET /api/matches/:id/leaderboard
    const lb = await request(app).get('/api/matches/demo/leaderboard');
    expect(lb.status).toBe(200);
    expect(Array.isArray(lb.body.leaderboard)).toBe(true);

    // 8. POST /api/matches/:id/chat
    const chat = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'Go India!' });
    expect(chat.status).toBe(201);

    // 9. POST /api/matches/:id/ask
    const ask = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Where is the match?' });
    expect(ask.status).toBe(200);
    expect(typeof ask.body.answer).toBe('string');

    // 10. POST /api/matches/:id/simulate (fan gets 403)
    const simFan = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ action: 'start' });
    expect(simFan.status).toBe(403);
  });

  it('broadcasts a single ball event cleanly to 50 simultaneous WebSocket clients (<1s)', async () => {
    const server = http.createServer();
    const gw = new MatchWebSocketGateway();
    gw.setBallsFetcher(async () => []);
    gw.attach(server);

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;

    const clients: WebSocket[] = [];
    const openPromises: Promise<void>[] = [];
    const msgPromises: Promise<number>[] = [];

    for (let i = 0; i < 50; i += 1) {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=0`);
      clients.push(ws);
      openPromises.push(new Promise((res, rej) => { ws.once('open', () => res()); ws.once('error', rej); }));
      msgPromises.push(
        new Promise((res, rej) => {
          const t = setTimeout(() => rej(new Error(`Client ${i} timed out`)), 2000);
          ws.once('message', (raw) => {
            clearTimeout(t);
            const parsed = JSON.parse(String(raw)) as { seq: number };
            res(parsed.seq);
          });
        })
      );
    }

    await Promise.all(openPromises);
    await new Promise((r) => setTimeout(r, 80));

    const startedAt = Date.now();
    gw.publishEvent('demo', {
      type: 'ball',
      seq: 101,
      matchId: 'demo',
      ball: { over: 12, ball: 3, runs: 4, extras: 0, wicket: false },
    });

    const seqs = await Promise.all(msgPromises);
    const elapsedMs = Date.now() - startedAt;

    expect(seqs).toHaveLength(50);
    expect(seqs.every((s) => s === 101)).toBe(true);
    expect(elapsedMs).toBeLessThan(1000);
    expect(gw.getStats().totalConnections).toBe(50);

    for (const c of clients) c.close();
    await gw.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
});
