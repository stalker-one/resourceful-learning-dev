import mongoose from 'mongoose';
import { afterAll, beforeAll, inject } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET ||= 'test-jwt-secret';
process.env.LOG_LEVEL ||= 'silent';
/**
 * Every sign-up now sends a welcome email (#1084), and fixtures sign up constantly. A developer's
 * `.env` must never turn that into real mail: suites about email pass their own recording mailer.
 */
process.env.EMAIL_ENABLED = 'false';
/**
 * Fixtures create accounts in bulk from one address, which is exactly what the registration cap
 * refuses in production (#631, #645). A suite about leaderboards tripping it is not a finding, so
 * the cap is lifted here and the one test that is *about* the cap sets its own low value.
 */
process.env.AUTH_REGISTER_PER_HOUR ||= '10000';

// Each test file talks to its own database on the shared in-memory server.
const dbName = `rl_test_${process.pid}_${Math.random().toString(36).slice(2, 8)}`;
process.env.MONGODB_URI = new URL(dbName, inject('mongoUri')).toString();

beforeAll(async () => {
  await mongoose.connect(process.env.MONGODB_URI as string);
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
