import { Router } from 'express';
import { getFeaturesResponse } from '../../core/features/index.js';
import type { ServerModule } from '../types.js';

/** `GET /api/features` — the flag catalogue the client registry reads at boot. */
export const featuresModule: ServerModule = {
  key: 'features',
  mount(app, ctx) {
    const router = Router();
    router.get('/features', (_req, res) => {
      res.json(getFeaturesResponse(ctx.config.featuresEnabled));
    });
    app.use('/api', router);
  },
};
