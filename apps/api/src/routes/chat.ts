import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { getChatHistory, postChatMessage } from '../services/chat/chatService.js';

export const chatRouter = Router();

const chatBodySchema = z.object({
  text: z.string(),
});

// POST /api/matches/:id/chat
chatRouter.post('/:id/chat', requireAuth, async (req, res, next) => {
  try {
    const parsed = chatBodySchema.parse(req.body);
    const message = await postChatMessage({
      matchId: req.params.id!,
      user: req.user!,
      text: parsed.text,
    });
    res.status(201).json({ message });
  } catch (err) {
    const retryAfter = (err as { details?: { retryAfterSeconds?: number } })?.details
      ?.retryAfterSeconds;
    if (retryAfter) {
      res.setHeader('Retry-After', String(retryAfter));
    }
    next(err);
  }
});

// GET /api/matches/:id/chat?limit=50
chatRouter.get('/:id/chat', async (req, res, next) => {
  try {
    const rawLimit = req.query.limit;
    const limit = rawLimit === undefined ? 50 : Number(rawLimit);
    const messages = await getChatHistory(req.params.id!, Number.isFinite(limit) ? limit : 50);
    res.status(200).json({ matchId: req.params.id!, messages });
  } catch (err) {
    next(err);
  }
});
