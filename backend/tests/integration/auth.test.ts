import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { authenticate } from '../../src/middleware/authenticate';
import { requireAdmin } from '../../src/middleware/requireAdmin';
import { errorHandler } from '../../src/middleware/errorHandler';
import express from 'express';
import { createTestApp, createUserToken } from '../support/api';

const registerBody = {
  name: 'Asha Rao',
  email: 'Asha@Example.com',
  password: 'secret-pass-1',
};

describe('POST /api/auth/register', () => {
  it('creates a normal user and never returns the password hash', async () => {
    const { app } = createTestApp();

    const response = await request(app).post('/api/auth/register').send(registerBody);

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      name: 'Asha Rao',
      email: 'asha@example.com',
      role: 'user',
    });
    expect(response.body.data.id).toEqual(expect.any(String));
    expect(response.text).not.toContain('passwordHash');
    expect(response.text).not.toContain('secret-pass-1');
  });

  it('rejects a role field so registration cannot create an admin', async () => {
    const { app } = createTestApp();

    const response = await request(app)
      .post('/api/auth/register')
      .send({ ...registerBody, role: 'admin' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects a duplicate email whatever the letter case', async () => {
    const { app } = createTestApp();
    await request(app).post('/api/auth/register').send(registerBody).expect(201);

    const response = await request(app)
      .post('/api/auth/register')
      .send({ ...registerBody, email: 'asha@EXAMPLE.com' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('rejects a password shorter than 8 characters with a field detail', async () => {
    const { app } = createTestApp();

    const response = await request(app)
      .post('/api/auth/register')
      .send({ ...registerBody, password: 'short' });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toContainEqual({
      field: 'password',
      message: expect.any(String),
    });
  });
});

describe('POST /api/auth/login', () => {
  it('returns a token and the user for valid credentials', async () => {
    const { app } = createTestApp();
    await request(app).post('/api/auth/register').send(registerBody).expect(201);

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'asha@example.com', password: registerBody.password });

    expect(response.status).toBe(200);
    expect(response.body.data.token).toEqual(expect.any(String));
    expect(response.body.data.user).toMatchObject({ email: 'asha@example.com', role: 'user' });
  });

  it('rejects a password longer than 72 bytes instead of matching its prefix', async () => {
    const { app } = createTestApp();
    const password = 'x'.repeat(72);
    await request(app)
      .post('/api/auth/register')
      .send({ ...registerBody, password })
      .expect(201);

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'asha@example.com', password: `${password}extra` });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('gives the same error for an unknown email and a wrong password', async () => {
    const { app } = createTestApp();
    await request(app).post('/api/auth/register').send(registerBody).expect(201);

    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: 'asha@example.com', password: 'not-the-password' });
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: registerBody.password });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');
  });
});

describe('authentication guard', () => {
  const buildGuardedApp = () => {
    const { services } = createTestApp();
    const guard = authenticate(services.userRepository, services.tokens);
    const app = express();
    app.get('/private', guard, (_req, res) => {
      res.json({ data: 'ok' });
    });
    app.get('/admin', guard, requireAdmin, (_req, res) => {
      res.json({ data: 'ok' });
    });
    app.use(errorHandler);
    return app;
  };

  it('rejects a request without a token', async () => {
    const response = await request(buildGuardedApp()).get('/private');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('rejects a token with a bad signature', async () => {
    const response = await request(buildGuardedApp())
      .get('/private')
      .set('Authorization', 'Bearer not.a.token');

    expect(response.status).toBe(401);
  });

  it('accepts a valid token and returns 403 for a normal user on an admin route', async () => {
    const { app } = createTestApp();
    await request(app).post('/api/auth/register').send(registerBody).expect(201);
    const token = await createUserToken(app, 'asha@example.com', registerBody.password);

    await request(buildGuardedApp())
      .get('/private')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const forbidden = await request(buildGuardedApp())
      .get('/admin')
      .set('Authorization', `Bearer ${token}`);

    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe('FORBIDDEN');
  });
});

describe('auth rate limiting', () => {
  it('returns 429 once the limit is passed', async () => {
    const { app } = createTestApp({ authRateLimitMax: 2 });

    await request(app).post('/api/auth/login').send({ email: 'a@b.co', password: 'x'.repeat(9) });
    await request(app).post('/api/auth/login').send({ email: 'a@b.co', password: 'x'.repeat(9) });
    const third = await request(app)
      .post('/api/auth/login')
      .send({ email: 'a@b.co', password: 'x'.repeat(9) });

    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe('RATE_LIMITED');
  });
});
