import type { Server } from 'node:http';
import { createApp } from './app.js';
import { createCache } from './core/cache/index.js';
import { ConfigError, loadConfig, loadDotenv } from './core/config/index.js';
import { createEngineGateway } from './core/engineGateway/index.js';
import { connectDb, disconnectDb } from './core/db/index.js';
import { configureLogger, logger } from './core/logger/index.js';
import { initQueues } from './legacy/queues/index.js';
import SchoolSubject from './legacy/models/SchoolSubject.js';
import { ensureUploadsRoot } from './legacy/utils/localUpload.js';
import { startTrialSweeper } from './modules/billing/trial.js';

/** Boot: config → db → app → listen. Exits non-zero on bad config so a broken deploy fails fast. */
export async function start(): Promise<Server> {
  loadDotenv();
  let config;
  try {
    config = loadConfig();
  } catch (err) {
    if (err instanceof ConfigError) {
      logger.fatal({ issues: err.issues }, 'Invalid server configuration: set the variables in the repository-root .env (see .env.example)');
      process.exit(1);
    }
    throw err;
  }
  const log = configureLogger(config.logLevel);
  ensureUploadsRoot();

  if (config.mongoUri) {
    try {
      await connectDb(config.mongoUri, config.mongoDbName);
      try {
        await SchoolSubject.syncIndexes();
        try { await SchoolSubject.collection.dropIndex('key_1'); } catch { /* index already gone */ }
      } catch (err) {
        log.warn({ err }, 'index sync warning');
      }
      if (config.queuesEnabled) await initQueues();
    } catch (err) {
      // /api/health reports 503 until the connection comes back; the process stays up for diagnostics.
      log.error({ err }, 'MongoDB connection failed');
    }
  }

  const cache = await createCache({ redisUrl: config.redisUrl });
  const engine = createEngineGateway(config);
  log.info({ engine: engine ? engine.baseUrl : 'not configured', cache: cache.backend }, 'gateway ready');
  const app = createApp({ config, engine, cache });
  // Admin-granted trials (and stranded Stripe trials) need a tick outside Stripe's webhooks (#899).
  if (!config.isTest) startTrialSweeper();
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(config.port, () => {
      log.info({ port: config.port, env: config.env }, 'server listening');
      resolve(s);
    });
  });

  const shutdown = (signal: string) => {
    log.info({ signal }, 'shutting down');
    server.close(() => {
      Promise.allSettled([disconnectDb(), cache.close()]).finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));

  return server;
}

await start();
