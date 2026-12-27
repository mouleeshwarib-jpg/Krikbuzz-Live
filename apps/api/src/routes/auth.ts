import { Router } from 'express';
import { z } from 'zod';
import { loginUser, signupUser } from '../services/auth/authService.js';
import { requireAuth } from '../middleware/auth.js';

export const authRouter = Router();

// Note: `role` is intentionally NOT in the schema and ignored if sent by clients.
const signupSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address').max(254),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  name: z.string().trim().min(1, 'Name is required').max(80),
});

const loginSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address').max(254),
  password: z.string().min(1, 'Password is required').max(128),
});

authRouter.post('/signup', async (req, res, next) => {
  try {
    const parsed = signupSchema.parse(req.body);
    const result = await signupUser(parsed);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.parse(req.body);
    const result = await loginUser(parsed);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.status(200).json({ user: req.user });
});
