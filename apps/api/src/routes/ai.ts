import { Router } from 'express';
import { z } from 'zod';
import { askMatch } from '../services/ai/askMatchService.js';
import { getRecentCommentary } from '../services/ai/commentaryService.js';

export const aiRouter = Router();

const askBodySchema = z.object({
  question: z.string(),
});

// POST /api/matches/:id/ask
aiRouter.post('/:id/ask', async (req, res, next) => {
  try {
    const parsed = askBodySchema.parse(req.body);
    const result = await askMatch({
      matchId: req.params.id!,
      question: parsed.question,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

// GET /api/matches/:id/commentary?limit=30
aiRouter.get('/:id/commentary', async (req, res, next) => {
  try {
    const rawLimit = req.query.limit;
    const limit = rawLimit === undefined ? 30 : Number(rawLimit);
    const commentary = await getRecentCommentary(
      req.params.id!,
      Number.isFinite(limit) ? limit : 30
    );
    res.status(200).json({ matchId: req.params.id!, commentary });
  } catch (err) {
    next(err);
  }
});
