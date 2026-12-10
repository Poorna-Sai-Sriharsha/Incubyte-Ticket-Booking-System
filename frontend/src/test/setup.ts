import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { authStore } from '../api/client';
import { server } from './server';

beforeAll(() => server.listen());

afterEach(() => {
  cleanup();
  server.resetHandlers();
  sessionStorage.clear();
  authStore.token = null;
});

afterAll(() => server.close());
