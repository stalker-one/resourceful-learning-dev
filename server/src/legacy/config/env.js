import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const serverRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

export function loadEnv() {
  /*
   * Never under test, deliberately.
   *
   * This runs at import time, and the app's import graph reaches it, so every test file used to
   * pull the developer's real `.env` into `process.env` before its first assertion. Three tests
   * then passed here and failed on a runner that has no `.env` at all: one needed
   * ACCESS_TOKEN_SECRET, one FEATURES_ENABLED, one a Stripe price id, and all three were being
   * handed them by a file nobody had mentioned (#836).
   *
   * `src/test/setup.ts` sets NODE_ENV=test before any of this is imported, and each test provides
   * what it needs, so the suite now answers the same way in both places.
   */
  if (process.env.NODE_ENV === 'test') return;
  // One configuration file for every service: the repository-root .env.
  const rootPath = path.join(serverRoot, '..', '.env');
  try {
    if (fs.existsSync(rootPath)) {
      dotenv.config({ path: rootPath });
    }
  } catch {
    /* the typed loader in core/config reports what is missing */
  }
}

loadEnv();

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error(
      'JWT_SECRET is not set. Refusing to start. Add it to the repository-root .env (see .env.example).',
    );
  }
  return secret;
}

export function assertJwtSecret() {
  getJwtSecret();
}

/**
 * The secret a modern access token (`core/auth/tokens.ts`) is signed with — the same fallback
 * `core/auth/middleware.ts`'s `requireAuth` uses, so `studentAuth`'s Bearer path (#mobile-token-auth)
 * verifies against the exact same key a token was issued with.
 */
export function getAccessTokenSecret() {
  return process.env.ACCESS_TOKEN_SECRET || getJwtSecret();
}
