import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: false,
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup/setup.ts'],
    testTimeout: 30_000,
    hookTimeout: 120_000,
    // One replica set is shared, so files run one at a time to stay deterministic.
    fileParallelism: false,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/server.ts', 'src/seed-admin.ts', 'src/**/*.model.ts'],
      reporter: ['text', 'html', 'json-summary'],
    },
  },
});
