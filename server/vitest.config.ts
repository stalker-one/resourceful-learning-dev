import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: ['src/test/globalSetup.ts'],
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.{ts,js}', 'scripts/**/*.test.js'],
    hookTimeout: 120_000,
    testTimeout: 30_000,
  },
});
