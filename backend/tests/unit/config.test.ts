import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/config/env';

const validEnv = {
  NODE_ENV: 'test',
  PORT: '4000',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/event_tickets?replicaSet=rs0',
  JWT_SECRET: 'a'.repeat(40),
  JWT_EXPIRES_IN: '1h',
  CORS_ORIGINS: 'http://localhost:5173, http://localhost:4173',
  AUTH_RATE_LIMIT_MAX: '20',
};

describe('loadConfig', () => {
  it('reads a valid environment into typed settings', () => {
    const config = loadConfig(validEnv);

    expect(config).toMatchObject({
      nodeEnv: 'test',
      port: 4000,
      mongodbUri: validEnv.MONGODB_URI,
      jwtExpiresIn: '1h',
      authRateLimitMax: 20,
    });
    expect(config.corsOrigins).toEqual(['http://localhost:5173', 'http://localhost:4173']);
  });

  it('refuses a JWT secret shorter than 32 characters', () => {
    expect(() => loadConfig({ ...validEnv, JWT_SECRET: 'too-short' })).toThrowError(/JWT_SECRET/);
  });

  it('refuses an empty JWT secret, so the example env cannot start the app', () => {
    expect(() => loadConfig({ ...validEnv, JWT_SECRET: '' })).toThrowError(/JWT_SECRET/);
  });

  it('refuses a missing MongoDB URI', () => {
    expect(() => loadConfig({ ...validEnv, MONGODB_URI: '' })).toThrowError(/MONGODB_URI/);
  });

  it('refuses a MongoDB URI that is not a connection string', () => {
    expect(() => loadConfig({ ...validEnv, MONGODB_URI: 'localhost:27017' })).toThrowError(
      /MONGODB_URI/,
    );
  });

  it('refuses a port that is not a number', () => {
    expect(() => loadConfig({ ...validEnv, PORT: 'http' })).toThrowError(/PORT/);
  });
});
