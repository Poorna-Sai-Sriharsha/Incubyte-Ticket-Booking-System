import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler, notFoundHandler } from '../../src/middleware/errorHandler';
import { AppError } from '../../src/shared/errors';

const buildApp = () => {
  const app = express();
  app.get('/known', () => {
    throw new AppError(409, 'INSUFFICIENT_SEATS', 'Only 3 seats are left');
  });
  app.get('/boom', () => {
    throw new Error('secret internal detail');
  });
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
};

describe('error handling', () => {
  it('formats a known error with the shared error shape', async () => {
    const response = await request(buildApp()).get('/known');

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: 'INSUFFICIENT_SEATS', message: 'Only 3 seats are left', details: [] },
    });
  });

  it('hides unexpected errors behind a generic 500', async () => {
    const response = await request(buildApp()).get('/boom');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong', details: [] },
    });
    expect(response.text).not.toContain('secret internal detail');
  });

  it('returns a 404 in the shared shape for unknown routes', async () => {
    const response = await request(buildApp()).get('/missing');

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('ROUTE_NOT_FOUND');
  });
});
