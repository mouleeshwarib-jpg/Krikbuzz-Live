import type { PublicUser, UserRole } from '@krikbuzz/shared';

declare global {
  namespace Express {
    interface Request {
      user?: PublicUser & { role: UserRole };
    }
  }
}

export {};
