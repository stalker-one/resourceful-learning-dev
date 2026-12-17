import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { server } from './msw/server';

/*
 * How long a `findBy*` or `waitFor` is allowed to wait (#985).
 *
 * #980 raised vitest's `testTimeout`, which is the budget for a whole test case. This is a
 * different clock: Testing Library's own, and 1000ms by default. It is what these queries are
 * actually waiting on, and under `npm test` — 160 jsdom environments in flight with v8 coverage
 * instrumenting every module — a round trip through MSW and a re-render does not reliably land
 * inside a second. Two files have now gone red this way, each passing on its own three times out
 * of three.
 *
 * Five seconds, not "never fail": a query for something that genuinely never appears still fails,
 * four seconds later. It weakens no assertion — a test that passes in 1.2s rather than 0.9s was
 * always correct, and the one-second ceiling was only ever a guess about the hardware.
 */
configure({ asyncUtilTimeout: 5_000 });

// Every test runs against the MSW handlers; anything that escapes to a real network is a failure.
beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});
