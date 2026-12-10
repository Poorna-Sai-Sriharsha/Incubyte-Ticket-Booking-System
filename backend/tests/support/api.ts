import type { Express } from 'express';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp, createServices, type AppServices } from '../../src/app';
import { loadConfig, type AppConfig } from '../../src/config/env';
import { hashPassword } from '../../src/modules/auth/password';
import { systemClock } from '../../src/shared/clock';

const baseEnv = {
  NODE_ENV: 'test',
  PORT: '0',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/event_tickets_test?replicaSet=rs0',
  JWT_SECRET: 'test-secret-value-with-enough-characters',
  JWT_EXPIRES_IN: '1h',
  CORS_ORIGINS: 'http://localhost:5173',
  AUTH_RATE_LIMIT_MAX: '1000',
};

export const testConfig = (overrides: Partial<AppConfig> = {}): AppConfig => ({
  ...loadConfig(baseEnv),
  ...overrides,
});

export function createTestServices(overrides: Partial<AppConfig> = {}): AppServices {
  return createServices({
    config: testConfig(overrides),
    clock: systemClock,
    connection: mongoose.connection,
  });
}

export function createTestApp(overrides: Partial<AppConfig> = {}): {
  app: Express;
  services: AppServices;
} {
  const services = createTestServices(overrides);
  return { app: createApp(services), services };
}

export async function createUserToken(
  app: Express,
  email: string,
  password: string,
): Promise<string> {
  const response = await request(app).post('/api/auth/login').send({ email, password }).expect(200);
  return response.body.data.token as string;
}

export async function createAdminToken(
  app: Express,
  services: AppServices,
  email = 'admin@example.com',
  password = 'admin-password-1',
): Promise<string> {
  await services.userRepository.create({
    name: 'Box Office Admin',
    email,
    passwordHash: await hashPassword(password),
    role: 'admin',
  });
  return createUserToken(app, email, password);
}

export async function registerAndToken(
  app: Express,
  email: string,
  password = 'reader-password-1',
): Promise<string> {
  await request(app)
    .post('/api/auth/register')
    .send({ name: 'Reader One', email, password })
    .expect(201);
  return createUserToken(app, email, password);
}
