import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(here, 'src'),
      '@contracts': path.resolve(here, 'src/contracts'),
    },
  },
  test: {
    environment: 'jsdom',
    /*
     * Worker threads, not child processes: the same 1,103 tests in two thirds of the time (#1178,
     * 307s to 208s locally). Each file still gets its own jsdom and module registry; turning
     * isolation off as well was faster again but let `vi.mock`s leak between files.
     */
    pool: 'threads',
    css: { modules: { classNameStrategy: 'non-scoped' } },
    setupFiles: ['src/test/setup.ts'],
    /*
     * Vitest's 5s default is a unit-test budget, and most of this suite is unit tests. A handful
     * are not: the teacher hub's "assign a past paper and a Skills Quest topic" drives about
     * twenty-five clicks, selects and awaits through MSW, covering two assignment flows in one
     * `it`.
     *
     * `npm test` is `vitest run --coverage`, and the v8 provider instruments every module a test
     * touches. That one test finishes in under two seconds on its own and lands at ~5.1s in the
     * full instrumented run — so `npx vitest run` was green and `npm test`, which is what CI
     * runs, was red, every time (#979).
     *
     * Fifteen seconds, not a number large enough never to fail: a test that genuinely hangs still
     * fails, ten seconds later than it used to. Splitting that `it` in two is worth doing on its
     * own merits, but on its own it would leave the next long test one coverage upgrade away from
     * the same red.
     */
    testTimeout: 15_000,
    hookTimeout: 15_000,
    include: ['src/**/*.{test,spec}.{js,ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/ui/**/*.{ts,tsx}'],
      exclude: ['src/ui/gallery/**', 'src/ui/TokensPage.tsx', 'src/ui/tokenCatalogue.ts', 'src/ui/**/index.ts', 'src/ui/**/*.test.tsx'],
      thresholds: { statements: 70 },
    },
  },
});
