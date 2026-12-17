import { Router } from 'express';
import type { ServerModule } from '../types.js';
import { mountSuggestionRoutes } from './suggestions-routes.js';

/** Sprint 0 demo module: proves flag-gated mounting end to end. */
export const toolsHubModule: ServerModule = {
  key: 'tools-hub',
  feature: 'tools-hub',
  mount(app, ctx) {
    const router = Router();
    router.get('/tools-hub', (_req, res) => {
      res.json({ key: 'tools-hub', ok: true });
    });
    app.use('/api', router);
    mountSuggestionRoutes(app, ctx);
  },
};
