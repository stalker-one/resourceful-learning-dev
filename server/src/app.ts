import { createHash } from 'node:crypto';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { createMemoryCache, type Cache } from './core/cache/index.js';
import type { Config } from './core/config/index.js';
import { createEngineGateway, type EngineGateway } from './core/engineGateway/index.js';
import { errorHandler, notFound } from './core/errors/index.js';
import { publicCache } from './core/http/publicCache.js';
import { requestLogger } from './core/logger/index.js';
import { createMailer, type Mailer } from './core/mailer/index.js';
import { cookieParser, csrfProtection, handleCsrfError } from './legacy/middleware/csrfProtection.js';
import stripeWebhookRoutes from './legacy/routes/stripeWebhook.js';
import { registerModules, type ServerModule } from './modules/index.js';

export type CreateAppOptions = {
  config: Config;
  /** Override the module list (tests mount a subset). */
  modules?: ServerModule[];
  /** Engine gateway; built from config when omitted, null when the engine is not configured. */
  engine?: EngineGateway | null;
  /** Shared cache; `main.ts` passes the Redis one, tests and defaults use memory. */
  cache?: Cache;
  /** Mailer; built from config when omitted. A test passes a stub and reads what was sent. */
  mailer?: Mailer;
};

/**
 * Express app factory. Pipeline: request id + logger → CORS → cookies → Stripe raw body →
 * JSON/urlencoded → helmet → static uploads → modules → 404 → error handler.
 */
export function createApp({ config, modules, engine, cache, mailer }: CreateAppOptions): Express {
  const app = express();
  const ctx = {
    config,
    engine: engine === undefined ? createEngineGateway(config) : engine,
    cache: cache ?? createMemoryCache(),
    mailer:
      mailer ??
      createMailer({
        enabled: config.emailEnabled,
        host: config.mail.host ?? '',
        port: config.mail.port,
        user: config.mail.user ?? '',
        password: config.mail.password ?? '',
        from: config.mail.from ?? '',
      }),
  };

  // Behind the host nginx reverse proxy in production (secure cookies, client IPs).
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(requestLogger);
  // Unchanged: `config.clientUri` always holds a real value (it has its own default), so this
  // reflects exactly the one web origin it always has — the `|| true` fallback is dead code
  // today, kept as it was rather than rewritten here.
  const webOrigin = config.clientUri || true;
  // In development only, the Expo dev server's own origin is also allowed (#mobile-token-auth)
  // — one explicit extra entry, never a wildcard. The native app itself sends no `Origin` header
  // at all, so this is for the web-based tooling around it (Expo's web preview, browser testing
  // of the same code), not the device.
  const devOrigin = !config.isProduction ? 'http://localhost:8081' : null;
  // An environment can also name exact extra origins via `CORS_EXTRA_ORIGINS` (#cors-extra-origins)
  // — e.g. a `NODE_ENV=production` dev host that still needs the Expo dev server's origin, which
  // `devOrigin` above never allows once `isProduction` is true. Empty/missing changes nothing.
  const extraOrigins = config.corsExtraOrigins;
  app.use(
    cors({
      origin(origin, callback) {
        if (
          webOrigin === true ||
          !origin ||
          origin === webOrigin ||
          origin === devOrigin ||
          extraOrigins.includes(origin)
        ) {
          callback(null, true);
          return;
        }
        callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
    }),
  );
  app.use(cookieParser());
  // Stripe verifies its signature over the raw body, so this mounts before the JSON parser.
  app.use('/api/stripe/webhook', stripeWebhookRoutes);
  // An English Hub page's content, edited whole in the admin (#989), outgrows the default 100 kB.
  app.use('/api/english-hub/admin/articles', express.json({ limit: '4mb' }));
  // A whole year of Revision Planner sessions is more than the default 100kb (#1130).
  app.use('/api/learning/revision-plans', express.json({ limit: '1mb' }));
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  // Relaxed cross-origin policies so YouTube / Google Slides embeds keep working.
  app.use(helmet({ crossOriginEmbedderPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } }));

  // Uploads are served on /uploads and /api/uploads: production proxies only forward /api/* here.
  app.use('/uploads', express.static(config.paths.uploads));
  app.use('/api/uploads', express.static(config.paths.uploads));

  app.get('/api/csrf-token', csrfProtection, (req, res) => {
    // csurf augments the request at runtime; it ships no Express 4 typings we can rely on.
    res.json({ csrfToken: (req as unknown as { csrfToken: () => string }).csrfToken() });
  });

  // Shared, anonymous reads every page makes: cached briefly so a remote MongoDB is not asked
  // the same question on every navigation (see core/http/publicCache).
  app.use(publicCache({
    cache: ctx.cache,
    namespace: createHash('sha1').update(config.featuresEnabled ?? '').digest('hex').slice(0, 8),
    routes: {
      '/api/site-settings': 60,
      '/api/key-stages': 300,
      '/api/features': 300,
    },
  }));

  registerModules(app, ctx, modules);

  app.use('/api', notFound);
  app.get('/', (_req, res) => {
    res.json({ success: true, message: 'Server is running.....' });
  });
  app.use(handleCsrfError);
  app.use(errorHandler(config.isProduction));

  return app;
}
