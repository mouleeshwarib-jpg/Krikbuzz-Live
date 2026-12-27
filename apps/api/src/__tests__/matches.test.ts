import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '@prisma/client';

const adminActions: unknown[] = [];

const mockUsers = new Map([
  [
    'fan_1',
    { id: 'fan_1', name: 'Fan', email: 'fan@example.com', role: UserRole.fan, avatarUrl: null },
  ],
  [
    'admin_1',
    { id: 'admin_1', name: 'Admin', email: 'admin@example.com', role: UserRole.admin, avatarUrl: null },
  ],
]);

const mockBalls = [
  {
    id: 'ball_1',
    matchId: 'demo',
    inningsNumber: 1,
    seq: 1,
    over: 1,
    ball: 1,
    runs: 1,
    extras: 0,
    extraType: 'none',
    totalRuns: 1,
    isLegal: true,
    wicket: false,
    wicketType: null,
    createdAt: new Date('2026-12-25T16:00:00Z'),
    striker: { name: 'Rohit Sharma' },
    bowler: { name: 'Mitchell Starc' },
    commentary: null,
  },
  {
    id: 'ball_2',
    matchId: 'demo',
    inningsNumber: 1,
    seq: 2,
    over: 1,
    ball: 2,
    runs: 4,
    extras: 0,
    extraType: 'none',
    totalRuns: 4,
    isLegal: true,
    wicket: false,
    wicketType: null,
    createdAt: new Date('2026-12-25T16:00:03Z'),
    striker: { name: 'Yashasvi Jaiswal' },
    bowler: { name: 'Mitchell Starc' },
    commentary: null,
  },
];

vi.mock('../db/prisma.js', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(async ({ where }: { where: { id?: string } }) =>
        where.id ? (mockUsers.get(where.id) ?? null) : null
      ),
    },
    match: {
      findMany: vi.fn(async () => [
        {
          id: 'demo',
          title: 'India vs Australia — 1st T20I',
          format: 'T20',
          oversPerInnings: 20,
          venue: 'Wankhede Stadium, Mumbai',
          status: 'live',
          currentInnings: 1,
          target: null,
          lastSeq: 2,
          resultText: null,
          startTime: new Date('2026-12-25T16:00:00Z'),
          teamA: { id: 't1', code: 'IND', name: 'India', shortName: 'IND', flagEmoji: '🇮🇳', primaryColor: '#2563eb' },
          teamB: { id: 't2', code: 'AUS', name: 'Australia', shortName: 'AUS', flagEmoji: '🇦🇺', primaryColor: '#eab308' },
          simulatorState: { isRunning: true, lastTickAt: new Date(), totalBallsSimulated: 2 },
          innings: [
            {
              inningsNumber: 1,
              battingTeam: { id: 't1', code: 'IND', name: 'India', shortName: 'IND', flagEmoji: '🇮🇳' },
              bowlingTeam: { id: 't2', code: 'AUS', name: 'Australia', shortName: 'AUS' },
              runs: 5,
              wickets: 0,
              legalBalls: 2,
              extrasTotal: 0,
              wides: 0,
              noBalls: 0,
              byes: 0,
              legByes: 0,
              striker: { id: 'p1', name: 'Rohit Sharma' },
              nonStriker: { id: 'p2', name: 'Yashasvi Jaiswal' },
              bowler: { id: 'b1', name: 'Mitchell Starc' },
              isCompleted: false,
            },
          ],
        },
      ]),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
        where.id === 'demo' ? { id: 'demo' } : null
      ),
    },
    ball: {
      findMany: vi.fn(async ({ where }: { where?: { matchId?: string; seq?: { gt?: number } } }) => {
        if (where?.matchId !== 'demo') return [];
        const gt = where?.seq?.gt ?? -1;
        return mockBalls.filter((b) => b.seq > gt).sort((a, b) => a.seq - b.seq);
      }),
    },
    adminAction: {
      create: vi.fn(async ({ data }: { data: unknown }) => {
        adminActions.push(data);
        return data;
      }),
    },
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
import { signAccessToken } from '../services/auth/authService.js';

describe('Matches API & Admin Simulator Contract', () => {
  const app = createApp();

  beforeEach(() => {
    adminActions.length = 0;
  });

  it('GET /api/matches returns live match list with computed scoreboard', async () => {
    const res = await request(app).get('/api/matches');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.matches)).toBe(true);
    expect(res.body.matches[0]).toMatchObject({
      id: 'demo',
      status: 'live',
      scoreboard: {
        runs: 5,
        wickets: 0,
        overs: '0.2',
        currentRunRate: 15,
      },
    });
  });

  it('GET /api/matches/:id/balls?since=<seq> matches exact contract and ascending order', async () => {
    const all = await request(app).get('/api/matches/demo/balls?since=0');
    expect(all.status).toBe(200);
    expect(all.body).toHaveProperty('balls');
    expect(all.body.balls).toHaveLength(2);
    expect(all.body.balls.map((b: { seq: number }) => b.seq)).toEqual([1, 2]);

    const after1 = await request(app).get('/api/matches/demo/balls?since=1');
    expect(after1.status).toBe(200);
    expect(after1.body.balls).toHaveLength(1);
    expect(after1.body.balls[0].seq).toBe(2);

    const invalidSince = await request(app).get('/api/matches/demo/balls?since=-5');
    expect(invalidSince.status).toBe(400);

    const unknownMatch = await request(app).get('/api/matches/unknown/balls?since=0');
    expect(unknownMatch.status).toBe(404);
  });

  it('POST /api/matches/:id/simulate requires admin role (401 unauth, 403 fan, 200 admin)', async () => {
    const unauth = await request(app).post('/api/matches/demo/simulate').send({ action: 'start' });
    expect(unauth.status).toBe(401);

    const fanToken = signAccessToken({ id: 'fan_1', email: 'fan@example.com', role: 'fan' });
    const fanRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ action: 'start' });
    expect(fanRes.status).toBe(403);

    const adminToken = signAccessToken({ id: 'admin_1', email: 'admin@example.com', role: 'admin' });
    const adminRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'start' });
    expect(adminRes.status).toBe(200);
    expect(adminRes.body).toMatchObject({
      matchId: 'demo',
      status: 'started',
      running: true,
    });
    expect(adminActions).toHaveLength(1);
  });
});
