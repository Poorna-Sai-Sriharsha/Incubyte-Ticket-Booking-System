import { afterAll, afterEach, beforeAll, expect } from 'vitest';
import { clearDatabase, connectTestDb, disconnectTestDb } from './test-db';

const isUnitTest = (): boolean => (expect.getState().testPath ?? '').includes('/unit/');

beforeAll(async () => {
  if (!isUnitTest()) await connectTestDb();
});

afterEach(async () => {
  if (!isUnitTest()) await clearDatabase();
});

afterAll(async () => {
  if (!isUnitTest()) await disconnectTestDb();
});
