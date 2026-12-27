import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PredictionBucket, Prisma, UserRole } from '@prisma/client';

interface MockPred {
  id: string;
  userId: string;
  matchId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
  actualRuns: number | null;
  actualBucket: PredictionBucket | null;
  pointsAwarded: number | null;
  isCorrect: boolean | null;
  scoredAt: Date | null;
  createdAt: Date;
}

interface MockLb {
  matchId: string;
  userId: string;
  totalPoints: number;
  correctPredictions: number;
  totalPredictions: number;
  updatedAt: Date;
}

const state = vi.hoisted(() => ({
  balls: [] as { id: string; matchId: string; inningsNumber: number; over: number; totalRuns: number }[],
  predictions: [] as {
    id: string;
    userId: string;
    matchId: string;
    innings: number;
    over: number;
    bucket: string;
    actualRuns: number | null;
    actualBucket: string | null;
    pointsAwarded: number | null;
    isCorrect: boolean | null;
    scoredAt: Date | null;
    createdAt: Date;
  }[],
  leaderboard: [] as {
    matchId: string;
    userId: string;
    totalPoints: number;
    correctPredictions: number;
    totalPredictions: number;
    updatedAt: Date;
  }[],
  currentInnings: 1,
  legalBalls: 0,
}));

const mockUsers = new Map([
  ['u1', { id: 'u1', name: 'Arjun', email: 'arjun@krikbuzz.live', role: UserRole.fan, avatarUrl: null }],
  ['u2', { id: 'u2', name: 'Meera', email: 'meera@krikbuzz.live', role: UserRole.fan, avatarUrl: null }],
  ['u3', { id: 'u3', name: 'Rohan', email: 'rohan@krikbuzz.live', role: UserRole.fan, avatarUrl: null }],
]);

vi.mock('../db/prisma.js', () => {
  const users = new Map([
    ['u1', { id: 'u1', name: 'Arjun', email: 'arjun@krikbuzz.live', role: 'fan', avatarUrl: null }],
    ['u2', { id: 'u2', name: 'Meera', email: 'meera@krikbuzz.live', role: 'fan', avatarUrl: null }],
    ['u3', { id: 'u3', name: 'Rohan', email: 'rohan@krikbuzz.live', role: 'fan', avatarUrl: null }],
  ]);

  const db = {
    user: {
      findUnique: vi.fn(async ({ where }: { where: { id?: string } }) =>
        where.id ? (users.get(where.id) ?? null) : null
      ),
    },
    match: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
        where.id === 'demo'
          ? { id: 'demo', status: 'live', currentInnings: state.currentInnings, oversPerInnings: 20 }
          : null
      ),
    },
    innings: {
      findUnique: vi.fn(async () => ({ legalBalls: state.legalBalls, isCompleted: false })),
    },
    ball: {
      findFirst: vi.fn(async ({ where }: { where: { matchId: string; inningsNumber: number; over: number } }) =>
        state.balls.find(
          (b) => b.matchId === where.matchId && b.inningsNumber === where.inningsNumber && b.over === where.over
        ) ?? null
      ),
      findMany: vi.fn(async ({ where }: { where: { matchId: string; inningsNumber: number; over: number } }) =>
        state.balls.filter(
          (b) => b.matchId === where.matchId && b.inningsNumber === where.inningsNumber && b.over === where.over
        )
      ),
    },
    prediction: {
      create: vi.fn(async ({ data }: { data: { userId: string; matchId: string; innings: number; over: number; bucket: string } }) => {
        const dup = state.predictions.find(
          (p) => p.userId === data.userId && p.matchId === data.matchId && p.innings === data.innings && p.over === data.over
        );
        if (dup) {
          const { Prisma: RealPrisma } = await vi.importActual<typeof import('@prisma/client')>('@prisma/client');
          throw new RealPrisma.PrismaClientKnownRequestError('Unique constraint failed', {
            code: 'P2002',
            clientVersion: '6.19.3',
          });
        }
        const row = {
          id: `pred_${state.predictions.length + 1}`,
          userId: data.userId,
          matchId: data.matchId,
          innings: data.innings,
          over: data.over,
          bucket: data.bucket,
          actualRuns: null,
          actualBucket: null,
          pointsAwarded: null,
          isCorrect: null,
          scoredAt: null,
          createdAt: new Date(),
        };
        state.predictions.push(row);
        return row;
      }),
      findMany: vi.fn(async ({ where }: { where: { matchId: string; innings?: number; over?: number; scoredAt?: null; userId?: string } }) =>
        state.predictions.filter((p) => {
          if (p.matchId !== where.matchId) return false;
          if (where.innings !== undefined && p.innings !== where.innings) return false;
          if (where.over !== undefined && p.over !== where.over) return false;
          if (where.scoredAt === null && p.scoredAt !== null) return false;
          if (where.userId !== undefined && p.userId !== where.userId) return false;
          return true;
        })
      ),
      updateMany: vi.fn(async ({ where, data }: { where: { id: string; scoredAt: null }; data: Record<string, unknown> }) => {
        const found = state.predictions.find((p) => p.id === where.id && p.scoredAt === null);
        if (!found) return { count: 0 };
        Object.assign(found, data);
        return { count: 1 };
      }),
    },
    leaderboardEntry: {
      upsert: vi.fn(async ({ where, update, create }: {
        where: { matchId_userId: { matchId: string; userId: string } };
        update: { totalPoints: { increment: number }; correctPredictions: { increment: number }; totalPredictions: { increment: number } };
        create: { matchId: string; userId: string; totalPoints: number; correctPredictions: number; totalPredictions: number };
      }) => {
        const existing = state.leaderboard.find(
          (e) => e.matchId === where.matchId_userId.matchId && e.userId === where.matchId_userId.userId
        );
        if (existing) {
          existing.totalPoints += update.totalPoints.increment;
          existing.correctPredictions += update.correctPredictions.increment;
          existing.totalPredictions += update.totalPredictions.increment;
          existing.updatedAt = new Date();
          return existing;
        }
        const row = { ...create, updatedAt: new Date() };
        state.leaderboard.push(row);
        return row;
      }),
      findMany: vi.fn(async ({ where }: { where: { matchId: string } }) =>
        state.leaderboard
          .filter((e) => e.matchId === where.matchId)
          .sort((a, b) => b.totalPoints - a.totalPoints || b.correctPredictions - a.correctPredictions)
          .map((e) => ({
            ...e,
            user: users.get(e.userId)!,
          }))
      ),
    },
    $transaction: vi.fn(async <T>(fn: (tx: typeof db) => Promise<T>) => fn(db)),
  };

  return { prisma: db };
});

import { createApp } from '../app.js';
import { signAccessToken } from '../services/auth/authService.js';
import {
  calculatePredictionPoints,
  scoreCompletedOver,
} from '../services/predictions/predictionService.js';

// Keep unused imports referenced cleanly
void mockUsers;
type _Unused = PredictionBucket | MockPred | MockLb;
const _unused: _Unused | null = null;
void _unused;

describe('Predictions & Leaderboard Engine (M4)', () => {
  const app = createApp();
  const u1Token = signAccessToken({ id: 'u1', email: 'arjun@krikbuzz.live', role: 'fan' });
  const u2Token = signAccessToken({ id: 'u2', email: 'meera@krikbuzz.live', role: 'fan' });
  const u3Token = signAccessToken({ id: 'u3', email: 'rohan@krikbuzz.live', role: 'fan' });

  beforeEach(() => {
    state.balls = [];
    state.predictions = [];
    state.leaderboard = [];
    state.currentInnings = 1;
    state.legalBalls = 0;
  });

  it('calculates exact (10), adjacent (3), and opposite (0) bucket scores accurately', () => {
    expect(calculatePredictionPoints('0-5', '0-5')).toEqual({ points: 10, isCorrect: true });
    expect(calculatePredictionPoints('6-10', '6-10')).toEqual({ points: 10, isCorrect: true });
    expect(calculatePredictionPoints('11+', '11+')).toEqual({ points: 10, isCorrect: true });

    expect(calculatePredictionPoints('0-5', '6-10')).toEqual({ points: 3, isCorrect: false });
    expect(calculatePredictionPoints('6-10', '0-5')).toEqual({ points: 3, isCorrect: false });
    expect(calculatePredictionPoints('6-10', '11+')).toEqual({ points: 3, isCorrect: false });
    expect(calculatePredictionPoints('11+', '6-10')).toEqual({ points: 3, isCorrect: false });

    expect(calculatePredictionPoints('0-5', '11+')).toEqual({ points: 0, isCorrect: false });
    expect(calculatePredictionPoints('11+', '0-5')).toEqual({ points: 0, isCorrect: false });
  });

  it('requires login, accepts valid prediction, rejects invalid bucket and duplicates', async () => {
    const unauth = await request(app).post('/api/matches/demo/predictions').send({
      innings: 1,
      over: 2,
      bucket: '6-10',
    });
    expect(unauth.status).toBe(401);

    const invalid = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${u1Token}`)
      .send({ innings: 1, over: 2, bucket: '20+' });
    expect(invalid.status).toBe(400);

    const valid = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${u1Token}`)
      .send({ innings: 1, over: 2, bucket: '6-10' });
    expect(valid.status).toBe(201);
    expect(valid.body.prediction).toMatchObject({ innings: 1, over: 2, bucket: '6-10' });

    const duplicate = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${u1Token}`)
      .send({ innings: 1, over: 2, bucket: '11+' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error).toBe('DUPLICATE_PREDICTION');
  });

  it('locks predictions once the first ball of the over (even illegal) has started', async () => {
    state.balls.push({ id: 'b1', matchId: 'demo', inningsNumber: 1, over: 2, totalRuns: 1 });

    const late = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${u1Token}`)
      .send({ innings: 1, over: 2, bucket: '6-10' });
    expect(late.status).toBe(409);
    expect(late.body.error).toBe('PREDICTION_LOCKED');

    state.currentInnings = 2;
    const pastInnings = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${u1Token}`)
      .send({ innings: 1, over: 5, bucket: '0-5' });
    expect(pastInnings.status).toBe(409);
    expect(pastInnings.body.error).toBe('PREDICTION_LOCKED');
  });

  it('scores completed over transactionally, prevents double-scoring, and updates leaderboard', async () => {
    await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${u1Token}`)
      .send({ innings: 1, over: 3, bucket: '6-10' });
    await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${u2Token}`)
      .send({ innings: 1, over: 3, bucket: '11+' });
    await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${u3Token}`)
      .send({ innings: 1, over: 3, bucket: '0-5' });

    // Over 3 totals 12 runs -> bucket "11+"
    state.balls.push(
      { id: 'b1', matchId: 'demo', inningsNumber: 1, over: 3, totalRuns: 4 },
      { id: 'b2', matchId: 'demo', inningsNumber: 1, over: 3, totalRuns: 6 },
      { id: 'b3', matchId: 'demo', inningsNumber: 1, over: 3, totalRuns: 2 }
    );

    const firstScore = await scoreCompletedOver({ matchId: 'demo', innings: 1, over: 3 });
    expect(firstScore).toEqual({ scoredCount: 3, actualRuns: 12, actualBucket: '11+' });

    // Idempotent retry must score 0 additional entries
    const secondScore = await scoreCompletedOver({ matchId: 'demo', innings: 1, over: 3 });
    expect(secondScore.scoredCount).toBe(0);

    const lb = await request(app).get('/api/matches/demo/leaderboard');
    expect(lb.status).toBe(200);
    expect(lb.body.leaderboard).toEqual([
      expect.objectContaining({ rank: 1, username: 'Meera', totalPoints: 10, correctPredictions: 1, totalPredictions: 1, accuracyPercentage: 100 }),
      expect.objectContaining({ rank: 2, username: 'Arjun', totalPoints: 3, correctPredictions: 0, totalPredictions: 1, accuracyPercentage: 0 }),
      expect.objectContaining({ rank: 3, username: 'Rohan', totalPoints: 0, correctPredictions: 0, totalPredictions: 1, accuracyPercentage: 0 }),
    ]);
  });
});
