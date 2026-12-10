import type { Express } from 'express';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp, createServices, type AppServices } from '../../src/app';
import { loadConfig, type AppConfig } from '../../src/config/env';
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
