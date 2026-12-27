import { PredictionBucket as PrismaPredictionBucket, Prisma } from '@prisma/client';
import type { LeaderboardEntryDTO, PredictionBucket } from '@krikbuzz/shared';
import { prisma } from '../../db/prisma.js';
import { HttpError } from '../../middleware/errorHandler.js';
import { getRunBucket } from '../cricket/scoringEngine.js';

const BUCKET_INDEX: Record<PredictionBucket, number> = {
  '0-5': 0,
  '6-10': 1,
  '11+': 2,
};

export function toPrismaBucket(bucket: PredictionBucket): PrismaPredictionBucket {
  if (bucket === '0-5') return PrismaPredictionBucket.BUCKET_0_5;
  if (bucket === '6-10') return PrismaPredictionBucket.BUCKET_6_10;
  return PrismaPredictionBucket.BUCKET_11_PLUS;
}

export function fromPrismaBucket(bucket: PrismaPredictionBucket): PredictionBucket {
  if (bucket === PrismaPredictionBucket.BUCKET_0_5) return '0-5';
  if (bucket === PrismaPredictionBucket.BUCKET_6_10) return '6-10';
  return '11+';
}

/**
 * Score a prediction bucket against the actual bucket:
 * - Exact match: 10 points (isCorrect = true)
 * - Adjacent bucket: 3 points (isCorrect = false)
 * - Opposite bucket: 0 points (isCorrect = false)
 */
export function calculatePredictionPoints(
  predicted: PredictionBucket,
  actual: PredictionBucket
): { points: number; isCorrect: boolean } {
  const diff = Math.abs(BUCKET_INDEX[predicted] - BUCKET_INDEX[actual]);
  if (diff === 0) return { points: 10, isCorrect: true };
  if (diff === 1) return { points: 3, isCorrect: false };
  return { points: 0, isCorrect: false };
}

export async function submitPrediction(params: {
  userId: string;
  matchId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
}) {
  const { userId, matchId, innings, over, bucket } = params;

  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: {
      id: true,
      status: true,
      currentInnings: true,
      oversPerInnings: true,
    },
  });

  if (!match) {
    throw new HttpError(404, 'MATCH_NOT_FOUND', `Match '${matchId}' was not found`);
  }

  if (match.status === 'completed') {
    throw new HttpError(409, 'MATCH_COMPLETED', 'Predictions are closed for completed matches');
  }

  if (over < 1 || over > match.oversPerInnings) {
    throw new HttpError(
      400,
      'INVALID_OVER',
      `Over must be between 1 and ${match.oversPerInnings}`
    );
  }

  // Lock if predicting for a past innings
  if (innings < match.currentInnings) {
    throw new HttpError(
      409,
      'PREDICTION_LOCKED',
      `Innings ${innings} is already completed; predictions are locked`
    );
  }

  // Lock if ANY delivery (even a wide or no-ball) of that over has already started
  const existingBallInOver = await prisma.ball.findFirst({
    where: { matchId, inningsNumber: innings, over },
    select: { id: true },
  });

  if (existingBallInOver) {
    throw new HttpError(
      409,
      'PREDICTION_LOCKED',
      `Over ${over} of innings ${innings} has already started; predictions are locked`
    );
  }

  // Pre-check current innings legalBalls guard as well
  if (innings === match.currentInnings) {
    const activeInnings = await prisma.innings.findUnique({
      where: { matchId_inningsNumber: { matchId, inningsNumber: innings } },
      select: { legalBalls: true, isCompleted: true },
    });
    if (activeInnings) {
      if (activeInnings.isCompleted) {
        throw new HttpError(
          409,
          'PREDICTION_LOCKED',
          `Innings ${innings} is already completed; predictions are locked`
        );
      }
      const startedOvers = Math.floor(activeInnings.legalBalls / 6) + (activeInnings.legalBalls % 6 > 0 ? 1 : 0);
      if (over <= startedOvers) {
        throw new HttpError(
          409,
          'PREDICTION_LOCKED',
          `Over ${over} of innings ${innings} has already started; predictions are locked`
        );
      }
    }
  }

  try {
    const created = await prisma.prediction.create({
      data: {
        userId,
        matchId,
        innings,
        over,
        bucket: toPrismaBucket(bucket),
      },
    });

    return {
      id: created.id,
      userId: created.userId,
      matchId: created.matchId,
      innings: created.innings,
      over: created.over,
      bucket: fromPrismaBucket(created.bucket),
      pointsAwarded: created.pointsAwarded,
      isCorrect: created.isCorrect,
      createdAt: created.createdAt.toISOString(),
    };
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      throw new HttpError(
        409,
        'DUPLICATE_PREDICTION',
        `You already submitted a prediction for innings ${innings}, over ${over}`
      );
    }
    throw err;
  }
}

/**
 * Atomically score all unscored predictions for a completed over and update the
 * leaderboard inside a single PostgreSQL transaction. Idempotent against retries.
 */
export async function scoreCompletedOver(params: {
  matchId: string;
  innings: number;
  over: number;
}): Promise<{ scoredCount: number; actualRuns: number; actualBucket: PredictionBucket }> {
  const { matchId, innings, over } = params;

  return prisma.$transaction(
    async (tx) => {
      const overBalls = await tx.ball.findMany({
        where: { matchId, inningsNumber: innings, over },
        select: { totalRuns: true },
      });

      const actualRuns = overBalls.reduce((sum, b) => sum + b.totalRuns, 0);
      const actualBucket = getRunBucket(actualRuns);
      const actualPrismaBucket = toPrismaBucket(actualBucket);

      const pending = await tx.prediction.findMany({
        where: {
          matchId,
          innings,
          over,
          scoredAt: null,
        },
      });

      if (pending.length === 0) {
        return { scoredCount: 0, actualRuns, actualBucket };
      }

      const now = new Date();
      let scoredCount = 0;

      for (const pred of pending) {
        const predictedBucket = fromPrismaBucket(pred.bucket);
        const { points, isCorrect } = calculatePredictionPoints(
          predictedBucket,
          actualBucket
        );

        // Conditional update prevents double-scoring under concurrent triggers.
        const updated = await tx.prediction.updateMany({
          where: { id: pred.id, scoredAt: null },
          data: {
            actualRuns,
            actualBucket: actualPrismaBucket,
            pointsAwarded: points,
            isCorrect,
            scoredAt: now,
          },
        });

        if (updated.count === 0) continue;
        scoredCount += 1;

        await tx.leaderboardEntry.upsert({
          where: { matchId_userId: { matchId, userId: pred.userId } },
          update: {
            totalPoints: { increment: points },
            correctPredictions: { increment: isCorrect ? 1 : 0 },
            totalPredictions: { increment: 1 },
          },
          create: {
            matchId,
            userId: pred.userId,
            totalPoints: points,
            correctPredictions: isCorrect ? 1 : 0,
            totalPredictions: 1,
          },
        });
      }

      return { scoredCount, actualRuns, actualBucket };
    },
    { maxWait: 10_000, timeout: 15_000 }
  );
}

/**
 * Compute ranked match leaderboard with tie-aware competition ranking.
 */
export async function getMatchLeaderboard(matchId: string): Promise<LeaderboardEntryDTO[]> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });

  if (!match) {
    throw new HttpError(404, 'MATCH_NOT_FOUND', `Match '${matchId}' was not found`);
  }

  const entries = await prisma.leaderboardEntry.findMany({
    where: { matchId },
    orderBy: [
      { totalPoints: 'desc' },
      { correctPredictions: 'desc' },
      { totalPredictions: 'asc' },
      { updatedAt: 'asc' },
    ],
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

  let currentRank = 0;
  let prevPoints = -1;
  let prevCorrect = -1;

  return entries.map((entry, idx) => {
    if (entry.totalPoints !== prevPoints || entry.correctPredictions !== prevCorrect) {
      currentRank = idx + 1;
      prevPoints = entry.totalPoints;
      prevCorrect = entry.correctPredictions;
    }

    const accuracyPercentage =
      entry.totalPredictions > 0
        ? Math.round((entry.correctPredictions * 10000) / entry.totalPredictions) / 100
        : 0;

    return {
      rank: currentRank,
      userId: entry.user.id,
      username: entry.user.name,
      avatarUrl: entry.user.avatarUrl,
      totalPoints: entry.totalPoints,
      correctPredictions: entry.correctPredictions,
      totalPredictions: entry.totalPredictions,
      accuracyPercentage,
    };
  });
}

export async function getUserPredictions(matchId: string, userId: string) {
  const rows = await prisma.prediction.findMany({
    where: { matchId, userId },
    orderBy: [{ innings: 'desc' }, { over: 'desc' }],
  });

  return rows.map((r) => ({
    id: r.id,
    matchId: r.matchId,
    innings: r.innings,
    over: r.over,
    bucket: fromPrismaBucket(r.bucket),
    actualRuns: r.actualRuns,
    actualBucket: r.actualBucket ? fromPrismaBucket(r.actualBucket) : null,
    pointsAwarded: r.pointsAwarded,
    isCorrect: r.isCorrect,
    scoredAt: r.scoredAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
  }));
}
