import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '@prisma/client';
import express from 'express';

const mockUsers = new Map<
  string,
  { id: string; name: string; email: string; passwordHash: string; role: UserRole; avatarUrl: string | null }
>();

vi.mock('../db/prisma.js', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(async ({ where }: { where: { email?: string; id?: string } }) => {
        if (where.email) {
          for (const u of mockUsers.values()) {
            if (u.email === where.email) return u;
          }
          return null;
        }
        if (where.id) {
          return mockUsers.get(where.id) ?? null;
        }
        return null;
      }),
      create: vi.fn(
        async ({
          data,
        }: {
          data: { name: string; email: string; passwordHash: string; role: UserRole };
        }) => {
          const id = `user_${mockUsers.size + 1}`;
          const record = {
            id,
            name: data.name,
            email: data.email,
            passwordHash: data.passwordHash,
            role: data.role,
            avatarUrl: null,
          };
          mockUsers.set(id, record);
          return record;
        }
      ),
    },
  },
}));

import { createApp } from '../app.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { errorHandler } from '../middleware/errorHandler.js';
import { hashPassword, signAccessToken, verifyPassword } from '../services/auth/authService.js';

describe('Authentication & RBAC (M1)', () => {
  const app = createApp();

  beforeEach(() => {
    mockUsers.clear();
  });

  it('POST /api/auth/signup creates a fan user, hashes password, and ignores client role', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      email: 'USER@Example.com',
      password: 'password123',
      name: 'Demo Fan',
      role: 'admin',
    });

    expect(res.status).toBe(201);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user).toMatchObject({
      name: 'Demo Fan',
      email: 'user@example.com',
      role: 'fan',
    });
    expect(res.body.user.passwordHash).toBeUndefined();

    const stored = [...mockUsers.values()][0]!;
    expect(stored.role).toBe(UserRole.fan);
    expect(stored.passwordHash).not.toBe('password123');
    expect(await verifyPassword('password123', stored.passwordHash)).toBe(true);
  });

  it('POST /api/auth/signup rejects duplicate email with 409', async () => {
    await request(app).post('/api/auth/signup').send({
      email: 'dup@example.com',
      password: 'password123',
      name: 'First',
    });

    const dup = await request(app).post('/api/auth/signup').send({
      email: 'dup@example.com',
      password: 'password456',
      name: 'Second',
    });

    expect(dup.status).toBe(409);
    expect(dup.body.error).toBe('EMAIL_EXISTS');
  });

  it('POST /api/auth/signup validates input and returns 400 on invalid payload', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      email: 'not-an-email',
      password: '123',
      name: '',
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  it('POST /api/auth/login succeeds with valid credentials and returns JWT', async () => {
    await request(app).post('/api/auth/signup').send({
      email: 'fan@example.com',
      password: 'password123',
      name: 'Cricket Fan',
    });

    const res = await request(app).post('/api/auth/login').send({
      email: 'FAN@example.com',
      password: 'password123',
    });

    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user).toMatchObject({
      name: 'Cricket Fan',
      email: 'fan@example.com',
      role: 'fan',
    });
  });

  it('POST /api/auth/login rejects wrong password or unknown email with 401', async () => {
    await request(app).post('/api/auth/signup').send({
      email: 'fan@example.com',
      password: 'password123',
      name: 'Cricket Fan',
    });

    const badPass = await request(app).post('/api/auth/login').send({
      email: 'fan@example.com',
      password: 'wrongpassword',
    });
    expect(badPass.status).toBe(401);

    const unknownEmail = await request(app).post('/api/auth/login').send({
      email: 'missing@example.com',
      password: 'password123',
    });
    expect(unknownEmail.status).toBe(401);
  });

  it('GET /api/auth/me enforces Bearer authentication', async () => {
    const unauth = await request(app).get('/api/auth/me');
    expect(unauth.status).toBe(401);

    const badToken = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badToken.status).toBe(401);

    const signup = await request(app).post('/api/auth/signup').send({
      email: 'me@example.com',
      password: 'password123',
      name: 'Me User',
    });

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${signup.body.token}`);

    expect(me.status).toBe(200);
    expect(me.body.user).toMatchObject({
      email: 'me@example.com',
      role: 'fan',
    });
  });

  it('requireRole("admin") denies fans with 403 and allows admins with 200', async () => {
    const testApp = express();
    testApp.get('/admin-only', requireAuth, requireRole('admin'), (_req, res) => {
      res.json({ ok: true });
    });
    testApp.use(errorHandler);

    const fanHash = await hashPassword('password123');
    const adminHash = await hashPassword('Admin@12345');

    mockUsers.set('fan_1', {
      id: 'fan_1',
      name: 'Fan One',
      email: 'fan1@example.com',
      passwordHash: fanHash,
      role: UserRole.fan,
      avatarUrl: null,
    });
    mockUsers.set('admin_1', {
      id: 'admin_1',
      name: 'Admin One',
      email: 'admin1@example.com',
      passwordHash: adminHash,
      role: UserRole.admin,
      avatarUrl: null,
    });

    const fanToken = signAccessToken({ id: 'fan_1', email: 'fan1@example.com', role: 'fan' });
    const adminToken = signAccessToken({ id: 'admin_1', email: 'admin1@example.com', role: 'admin' });

    const fanRes = await request(testApp)
      .get('/admin-only')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(fanRes.status).toBe(403);
    expect(fanRes.body.error).toBe('FORBIDDEN');

    const adminRes = await request(testApp)
      .get('/admin-only')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body).toEqual({ ok: true });
  });
});
