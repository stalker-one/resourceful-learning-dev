import { Router } from 'express';
import { countDocuments, dbName, dbReady, dbState } from '../../core/db/index.js';
import type { ServerModule } from '../types.js';

/** `GET /api/health` — 503 until MongoDB is connected (the Docker healthcheck relies on this). */
export const healthModule: ServerModule = {
  key: 'health',
  mount(app, ctx) {
    const router = Router();
    router.get('/health', (_req, res, next) => {
      const ok = dbReady();
      const engine = ctx.engine ? ctx.engine.state() : { configured: false };
      // Which database answered, and whether the past papers are in it: the two questions asked
      // whenever an environment looks empty.
      countDocuments('pastpapers')
        .then((pastPapers) => {
          res.status(ok ? 200 : 503).json({
            ok,
            db: dbState(),
            dbName: dbName(),
            pastPapers,
            engine,
            cache: ctx.cache.backend,
            uptime: process.uptime(),
          });
        })
        .catch(next);
    });
    app.use('/api', router);
  },
};
