import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

/** `server/` on disk — the same whether we run from `src/` (tsx) or `dist/` (tsc). */
export const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

const NodeEnv = z.enum(['development', 'test', 'production']);

const optionalUrl = z.string().url().optional();
const optionalSecret = z.string().min(16, 'must be at least 16 characters').optional();

/** Empty strings in `.env` mean "unset". */
const blankToUndefined = (value: unknown) => (typeof value === 'string' && value.trim() === '' ? undefined : value);
/** A JSON object env value (`{"key": value}`) validated with `valueSchema` per entry. */
const jsonRecord = <T extends z.ZodTypeAny>(valueSchema: T) =>
  z.preprocess((value) => {
    if (typeof value !== 'string') return value;
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  }, z.record(z.string(), valueSchema));

const schema = z.object({
  NODE_ENV: z.preprocess(blankToUndefined, NodeEnv.default('development')),
  PORT: z.preprocess(blankToUndefined, z.coerce.number().int().min(1).max(65535).default(5002)),
  CLIENT_URI: z.preprocess(blankToUndefined, z.string().default('http://localhost:5173')),
  // Exact origins only, comma-separated — no wildcard (#cors-extra-origins). Lets an environment
  // allow a second origin (e.g. the Expo dev server reaching a `NODE_ENV=production` dev host)
  // without changing `NODE_ENV` or `CLIENT_URI`. Empty/missing changes nothing.
  CORS_EXTRA_ORIGINS: z.preprocess(blankToUndefined, z.string().optional()),
  LOG_LEVEL: z.preprocess(blankToUndefined, z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).optional()),

  // MongoDB is URL-based (Atlas or remote); required outside tests.
  MONGODB_URI: z.preprocess(blankToUndefined, z.string().min(1).optional()),
  MONGODB_DB_NAME: z.preprocess(blankToUndefined, z.string().min(1).optional()),

  // Auth: JWT_SECRET drives the legacy cookies; access/refresh secrets arrive with #28.
  JWT_SECRET: z.preprocess(blankToUndefined, z.string().min(1, 'must not be empty')),
  ACCESS_TOKEN_SECRET: z.preprocess(blankToUndefined, optionalSecret),
  REFRESH_TOKEN_SECRET: z.preprocess(blankToUndefined, optionalSecret),
  ACCESS_TOKEN_TTL: z.preprocess(blankToUndefined, z.string().default('15m')),
  // The idle window: a session untouched for this long is gone. Every rotation pushes it forward,
  // so an account in regular use stays signed in (#481).
  REFRESH_TOKEN_TTL: z.preprocess(blankToUndefined, z.string().default('30d')),
  // Session rules (#481). One live session per account, with roles that may opt out of it, and an
  // absolute cap measured from the login — `0` leaves sessions uncapped.
  SESSION_SINGLE_DEVICE: z.preprocess(blankToUndefined, z.enum(['true', 'false']).default('true')),
  SESSION_SINGLE_DEVICE_EXEMPT_ROLES: z.preprocess(blankToUndefined, z.string().default('platform_admin')),
  SESSION_MAX_LIFETIME: z.preprocess(blankToUndefined, z.string().default('90d')),
  // How many accounts one caller address may create in an hour (#631). Generous enough for a
  // family or a staff room signing up together; a test that needs more accounts raises it.
  AUTH_REGISTER_PER_HOUR: z.preprocess(blankToUndefined, z.coerce.number().int().min(1).default(15)),

  // AI engine gateway (#35): base URL + shared secret, timeouts per call class, circuit breaker.
  ENGINE_BASE_URL: z.preprocess(blankToUndefined, optionalUrl),
  ENGINE_SERVICE_SECRET: z.preprocess(blankToUndefined, optionalSecret),
  ENGINE_TIMEOUT_READ_MS: z.preprocess(blankToUndefined, z.coerce.number().int().min(100).default(10_000)),
  ENGINE_TIMEOUT_GENERATE_MS: z.preprocess(blankToUndefined, z.coerce.number().int().min(100).default(120_000)),
  ENGINE_TIMEOUT_STREAM_MS: z.preprocess(blankToUndefined, z.coerce.number().int().min(100).default(60_000)),
  ENGINE_BREAKER_THRESHOLD: z.preprocess(blankToUndefined, z.coerce.number().int().min(1).default(5)),
  ENGINE_BREAKER_COOLDOWN_MS: z.preprocess(blankToUndefined, z.coerce.number().int().min(100).default(30_000)),
  // Redis: cache for the curriculum proxy (and queues); in-memory fallback when unset.
  REDIS_URL: z.preprocess(blankToUndefined, z.string().optional()),
  CURRICULUM_CACHE_TTL_S: z.preprocess(blankToUndefined, z.coerce.number().int().min(0).default(300)),
  ENABLE_QUEUES: z.preprocess(blankToUndefined, z.enum(['true', 'false']).default('false')),

  // Feature flags: comma-separated allowlist; unset keeps catalogue defaults.
  FEATURES_ENABLED: z.preprocess(blankToUndefined, z.string().optional()),

  // Outbound email (#631, #636). False until a provider is wired up; nothing pretends to have sent.
  EMAIL_ENABLED: z.preprocess(blankToUndefined, z.enum(['true', 'false']).default('false')),
  SMTP_HOST: z.preprocess(blankToUndefined, z.string().optional()),
  // 587 is STARTTLS, which is what Gmail and most providers want; 465 is implicit TLS.
  SMTP_PORT: z.preprocess(blankToUndefined, z.coerce.number().int().min(1).max(65535).default(587)),
  SMTP_USER: z.preprocess(blankToUndefined, z.string().optional()),
  SMTP_PASSWORD: z.preprocess(blankToUndefined, z.string().optional()),
  EMAIL_FROM: z.preprocess(blankToUndefined, z.string().optional()),

  // Worksheet Builder (#54): generations per calendar month by plan, JSON such as
  // {"one-subject":50,"school-pro-teacher":50,"insider":100}; unset keeps the defaults (#966).
  // My Exam Planner: `exam-years` limits it to Years 10 to 13 at release (#1149).
  EXAM_PLAN_ACCESS: z.preprocess(blankToUndefined, z.enum(['everyone', 'exam-years']).default('everyone')),
  WORKSHEET_QUOTAS: z.preprocess(blankToUndefined, jsonRecord(z.number().int().min(0)).optional()),

  // Stripe stays optional until billing is wired.
  STRIPE_SECRET_KEY: z.preprocess(blankToUndefined, z.string().optional()),
  STRIPE_WEBHOOK_SECRET: z.preprocess(blankToUndefined, z.string().optional()),
});

export type Env = z.infer<typeof schema>;

export type Config = {
  env: Env['NODE_ENV'];
  isProduction: boolean;
  isTest: boolean;
  port: number;
  clientUri: string;
  /** Exact extra CORS origins, already split and trimmed — empty when unset. */
  corsExtraOrigins: string[];
  logLevel: string;
  mongoUri: string | undefined;
  /** Explicit database name, for a URI whose path omits it (mongoose would default to `test`). */
  mongoDbName: string | undefined;
  jwtSecret: string;
  auth: {
    accessSecret?: string;
    refreshSecret?: string;
    accessTtl: string;
    refreshTtl: string;
    /** Absolute cap from the login; `'0'` (or anything unparseable) leaves sessions uncapped. */
    maxLifetime: string;
    /** Signing in ends this account's other sessions. */
    singleDevice: boolean;
    /** Roles that keep concurrent sessions even so — we share the admin panel. */
    singleDeviceExemptRoles: string[];
    /** Registrations allowed per caller address per hour. */
    registerPerHour: number;
  };
  engine: {
    baseUrl?: string;
    serviceSecret?: string;
    timeouts: { read: number; generate: number; stream: number };
    breaker: { threshold: number; cooldownMs: number };
  };
  redisUrl: string | undefined;
  cache: { curriculumTtlS: number };
  queuesEnabled: boolean;
  featuresEnabled: string | undefined;
  emailEnabled: boolean;
  mail: { host?: string; port: number; user?: string; password?: string; from?: string };
  examPlanAccess: 'everyone' | 'exam-years';
  quotas: { worksheets: Record<string, number> | undefined };
  stripe: { secretKey?: string; webhookSecret?: string };
  paths: { root: string; uploads: string };
};

export class ConfigError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Invalid server configuration:\n  - ${issues.join('\n  - ')}`);
    this.name = 'ConfigError';
  }
}

/**
 * Load the repository-root `.env` — the one configuration file every service reads (compose
 * passes the same file into the containers) — never overriding what the process already has.
 */
export function loadDotenv(root = serverRoot): void {
  const full = path.join(root, '..', '.env');
  if (fs.existsSync(full)) dotenv.config({ path: full, override: false });
}

/** Validate an environment (defaults to `process.env`) into typed settings; throws `ConfigError` listing every problem. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    throw new ConfigError(parsed.error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`));
  }
  const e = parsed.data;
  if (e.NODE_ENV !== 'test' && !e.MONGODB_URI) {
    throw new ConfigError(['MONGODB_URI: required outside NODE_ENV=test']);
  }
  if (e.NODE_ENV !== 'test') {
    // ADR-0004: sessions are signed with their own secrets, never a shared default.
    const missing = [
      !e.ACCESS_TOKEN_SECRET ? 'ACCESS_TOKEN_SECRET: required outside NODE_ENV=test' : '',
      !e.REFRESH_TOKEN_SECRET ? 'REFRESH_TOKEN_SECRET: required outside NODE_ENV=test' : '',
    ].filter(Boolean);
    if (missing.length > 0) throw new ConfigError(missing);
  }
  return {
    env: e.NODE_ENV,
    isProduction: e.NODE_ENV === 'production',
    isTest: e.NODE_ENV === 'test',
    port: e.PORT,
    clientUri: e.CLIENT_URI,
    corsExtraOrigins: (e.CORS_EXTRA_ORIGINS ?? '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    logLevel: e.LOG_LEVEL ?? (e.NODE_ENV === 'test' ? 'silent' : e.NODE_ENV === 'production' ? 'info' : 'debug'),
    mongoUri: e.MONGODB_URI,
    mongoDbName: e.MONGODB_DB_NAME,
    jwtSecret: e.JWT_SECRET,
    auth: {
      accessSecret: e.ACCESS_TOKEN_SECRET,
      refreshSecret: e.REFRESH_TOKEN_SECRET,
      accessTtl: e.ACCESS_TOKEN_TTL,
      refreshTtl: e.REFRESH_TOKEN_TTL,
      maxLifetime: e.SESSION_MAX_LIFETIME,
      singleDevice: e.SESSION_SINGLE_DEVICE === 'true',
      singleDeviceExemptRoles: e.SESSION_SINGLE_DEVICE_EXEMPT_ROLES.split(',')
        .map((role) => role.trim())
        .filter(Boolean),
      registerPerHour: e.AUTH_REGISTER_PER_HOUR,
    },
    engine: {
      baseUrl: e.ENGINE_BASE_URL,
      serviceSecret: e.ENGINE_SERVICE_SECRET,
      timeouts: {
        read: e.ENGINE_TIMEOUT_READ_MS,
        generate: e.ENGINE_TIMEOUT_GENERATE_MS,
        stream: e.ENGINE_TIMEOUT_STREAM_MS,
      },
      breaker: { threshold: e.ENGINE_BREAKER_THRESHOLD, cooldownMs: e.ENGINE_BREAKER_COOLDOWN_MS },
    },
    redisUrl: e.REDIS_URL,
    cache: { curriculumTtlS: e.CURRICULUM_CACHE_TTL_S },
    queuesEnabled: e.ENABLE_QUEUES === 'true',
    featuresEnabled: e.FEATURES_ENABLED,
    emailEnabled: e.EMAIL_ENABLED === 'true',
    mail: {
      host: e.SMTP_HOST,
      port: e.SMTP_PORT,
      user: e.SMTP_USER,
      password: e.SMTP_PASSWORD,
      from: e.EMAIL_FROM,
    },
    quotas: { worksheets: e.WORKSHEET_QUOTAS },
    examPlanAccess: e.EXAM_PLAN_ACCESS,
    stripe: { secretKey: e.STRIPE_SECRET_KEY, webhookSecret: e.STRIPE_WEBHOOK_SECRET },
    paths: { root: serverRoot, uploads: path.join(serverRoot, 'uploads') },
  };
}
