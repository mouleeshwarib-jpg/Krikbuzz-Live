import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { UserRole } from '@prisma/client';
import type { AuthResponse, PublicUser } from '@krikbuzz/shared';
import { prisma } from '../../db/prisma.js';
import { env } from '../../config/env.js';
import { HttpError } from '../../middleware/errorHandler.js';

const BCRYPT_ROUNDS = 10;
const DEV_TEST_FALLBACK_SECRET = 'krikbuzz-dev-only-jwt-secret-change-me';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  iat?: number;
  exp?: number;
}

function getJwtSecret(): string {
  if (env.JWT_SECRET && env.JWT_SECRET.trim().length > 0) {
    return env.JWT_SECRET;
  }
  if (env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be configured in production');
  }
  return DEV_TEST_FALLBACK_SECRET;
}

export async function hashPassword(plainPassword: string): Promise<string> {
  return bcrypt.hash(plainPassword, BCRYPT_ROUNDS);
}

export async function verifyPassword(
  plainPassword: string,
  passwordHash: string
): Promise<boolean> {
  return bcrypt.compare(plainPassword, passwordHash);
}

export function signAccessToken(user: Pick<PublicUser, 'id' | 'email' | 'role'>): string {
  const payload: AccessTokenPayload = {
    sub: user.id,
    email: user.email,
    role: user.role,
  };
  const options: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, getJwtSecret(), options);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as AccessTokenPayload;
    if (!decoded || typeof decoded.sub !== 'string' || !decoded.sub) {
      throw new HttpError(401, 'INVALID_TOKEN', 'Invalid authentication token');
    }
    return decoded;
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(401, 'INVALID_TOKEN', 'Invalid or expired authentication token');
  }
}

export function toPublicUser(user: {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl?: string | null;
}): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    ...(user.avatarUrl !== undefined ? { avatarUrl: user.avatarUrl } : {}),
  };
}

export async function signupUser(input: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthResponse> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const normalizedName = input.name.trim();

  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });

  if (existing) {
    throw new HttpError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
  }

  const passwordHash = await hashPassword(input.password);

  // SECURITY: Always enforce default role `fan` server-side regardless of request payload.
  const created = await prisma.user.create({
    data: {
      name: normalizedName,
      email: normalizedEmail,
      passwordHash,
      role: UserRole.fan,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      avatarUrl: true,
    },
  });

  const user = toPublicUser(created);
  const token = signAccessToken(user);

  return { token, user };
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  const normalizedEmail = input.email.trim().toLowerCase();

  const record = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: {
      id: true,
      name: true,
      email: true,
      passwordHash: true,
      role: true,
      avatarUrl: true,
    },
  });

  if (!record) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const valid = await verifyPassword(input.password, record.passwordHash);
  if (!valid) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const user = toPublicUser(record);
  const token = signAccessToken(user);

  return { token, user };
}

export async function getPublicUserById(userId: string): Promise<PublicUser | null> {
  const record = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      avatarUrl: true,
    },
  });

  return record ? toPublicUser(record) : null;
}
