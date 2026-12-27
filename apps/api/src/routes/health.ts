import { Router } from 'express';
import type { HealthResponse } from '@krikbuzz/shared';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  const payload: HealthResponse = { status: 'ok' };
  res.status(200).json(payload);
});
