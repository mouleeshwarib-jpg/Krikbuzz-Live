import type { RequestHandler } from 'express';
import type { UserRole } from '@krikbuzz/shared';
import { getPublicUserById, verifyAccessToken } from '../services/auth/authService.js';
import { HttpError } from './errorHandler.js';

function extractBearerToken(headerValue: string | undefined): string | null {
  if (!headerValue) return null;
  const parts = headerValue.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0]?.toLowerCase() !== 'bearer' || !parts[1]) {
    return null;
  }
  return parts[1];
}

export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      throw new HttpError(401, 'UNAUTHORIZED', 'Authentication token is required');
    }

    const payload = verifyAccessToken(token);
    const user = await getPublicUserById(payload.sub);
    if (!user) {
      throw new HttpError(401, 'UNAUTHORIZED', 'User account no longer exists');
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
};

export const optionalAuth: RequestHandler = async (req, _res, next) => {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      next();
      return;
    }

    const payload = verifyAccessToken(token);
    const user = await getPublicUserById(payload.sub);
    if (user) {
      req.user = user;
    }
    next();
  } catch {
    next();
  }
};

export function requireRole(...allowedRoles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(new HttpError(401, 'UNAUTHORIZED', 'Authentication is required'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new HttpError(403, 'FORBIDDEN', 'Insufficient permissions for this action'));
      return;
    }
    next();
  };
}
