import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  getBallsSince,
  getMatchDetails,
  listMatches,
} from '../services/cricket/matchService.js';
import {
  fetchOfficialMatchInfo,
  fetchOfficialMatchScorecard,
  getLiveScoreProviderStatus,
  getOfficialLiveMatches,
} from '../services/cricket/externalLiveFeed.js';
import { ballSimulator } from '../services/simulator/ballSimulator.js';

export const matchesRouter = Router();

const simulateBodySchema = z
  .object({
    action: z.enum(['start', 'stop', 'tick']).optional(),
    enabled: z.boolean().optional(),
    intervalMs: z.coerce.number().int().min(500).max(30_000).optional(),
  })
  .default({});

matchesRouter.get('/', async (_req, res, next) => {
  try {
    const matches = await listMatches();
    res.status(200).json({ matches });
  } catch (err) {
    next(err);
  }
});

// Official real-world live matches (DataSportsAPI v2 / CricketData.org — mounted BEFORE /:id)
matchesRouter.get('/external/providers', (_req, res) => {
  res.status(200).json(getLiveScoreProviderStatus());
});

matchesRouter.get('/external', async (_req, res, next) => {
  try {
    const feed = await getOfficialLiveMatches();
    res.status(200).json(feed);
  } catch (err) {
    next(err);
  }
});

matchesRouter.get('/external/:externalId/scorecard', async (req, res, next) => {
  try {
    const result = await fetchOfficialMatchScorecard(req.params.externalId!);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

matchesRouter.get('/external/:externalId', async (req, res, next) => {
  try {
    const result = await fetchOfficialMatchInfo(req.params.externalId!);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

matchesRouter.get('/:id', async (req, res, next) => {
  try {
    const match = await getMatchDetails(req.params.id);
    res.status(200).json({ match });
  } catch (err) {
    next(err);
  }
});

matchesRouter.get('/:id/balls', async (req, res, next) => {
  try {
    const rawSince = req.query.since;
    const since = rawSince === undefined ? 0 : Number(rawSince);
    if (!Number.isFinite(since) || since < 0) {
      throw new HttpError(400, 'INVALID_SINCE', 'Query parameter "since" must be a non-negative number');
    }

    const rawLimit = req.query.limit;
    const limit = rawLimit === undefined ? 500 : Number(rawLimit);
    if (!Number.isFinite(limit) || limit < 1) {
      throw new HttpError(400, 'INVALID_LIMIT', 'Query parameter "limit" must be a positive number');
    }

    const balls = await getBallsSince(req.params.id, since, limit);
    res.status(200).json({ balls });
  } catch (err) {
    next(err);
  }
});

// Admin-only simulator control (fans receive HTTP 403)
matchesRouter.post(
  '/:id/simulate',
  requireAuth,
  requireRole('admin'),
  async (req, res, next) => {
    try {
      const matchId = req.params.id!;
      const body = simulateBodySchema.parse(req.body ?? {});

      const exists = await prisma.match.findUnique({
        where: { id: matchId },
        select: { id: true },
      });
      if (!exists) {
        throw new HttpError(404, 'MATCH_NOT_FOUND', `Match '${matchId}' was not found`);
      }

      const action =
        body.action ?? (body.enabled === false ? 'stop' : 'start');

      let result: Record<string, unknown>;
      if (action === 'stop') {
        const stopped = await ballSimulator.stop(matchId);
        result = { status: 'stopped', running: false, ...stopped };
      } else if (action === 'tick') {
        const ticked = await ballSimulator.tick(matchId);
        result = {
          status: 'ticked',
          running: ballSimulator.isLocallyRunning(matchId),
          ball: ticked?.event ?? null,
        };
      } else {
        const started = await ballSimulator.start(matchId, body.intervalMs);
        result = {
          status: started.alreadyRunning ? 'already_running' : 'started',
          running: true,
          ...started,
        };
      }

      await prisma.adminAction.create({
        data: {
          adminId: req.user!.id,
          matchId,
          action: `simulator:${action}`,
          details: result as object,
        },
      });

      res.status(200).json({ matchId, ...result });
    } catch (err) {
      next(err);
    }
  }
);
