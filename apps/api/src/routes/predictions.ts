import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import {
  getMatchLeaderboard,
  getUserPredictions,
  submitPrediction,
} from '../services/predictions/predictionService.js';

export const predictionsRouter = Router();

const predictionBodySchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(1).max(50),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

// POST /api/matches/:id/predictions
predictionsRouter.post('/:id/predictions', requireAuth, async (req, res, next) => {
  try {
    const parsed = predictionBodySchema.parse(req.body);
    const prediction = await submitPrediction({
      userId: req.user!.id,
      matchId: req.params.id!,
      innings: parsed.innings,
      over: parsed.over,
      bucket: parsed.bucket,
    });
    res.status(201).json({ prediction });
  } catch (err) {
    next(err);
  }
});

// GET /api/matches/:id/predictions/me
predictionsRouter.get('/:id/predictions/me', requireAuth, async (req, res, next) => {
  try {
    const predictions = await getUserPredictions(req.params.id!, req.user!.id);
    res.status(200).json({ predictions });
  } catch (err) {
    next(err);
  }
});

// GET /api/matches/:id/leaderboard
predictionsRouter.get('/:id/leaderboard', async (req, res, next) => {
  try {
    const leaderboard = await getMatchLeaderboard(req.params.id!);
    res.status(200).json({ matchId: req.params.id!, leaderboard });
  } catch (err) {
    next(err);
  }
});
