import type { Express, RequestHandler, Router } from 'express';
import { adminAuth } from '../../legacy/middleware/adminAuth.js';
import adminRoutes from '../../legacy/routes/admin.js';
import adminApiKeysRoutes from '../../legacy/routes/adminApiKeys.js';
import adminContentRoutes from '../../legacy/routes/adminContent.js';
import adminFlashcardsRoutes from '../../legacy/routes/adminFlashcards.js';
import adminPastPapersRoutes from '../../legacy/routes/adminPastPapers.js';
import adminPromosRoutes from '../../legacy/routes/adminPromos.js';
import adminReportsRoutes from '../../legacy/routes/adminReports.js';
import adminResourcesRoutes from '../../legacy/routes/adminResources.js';
import adminStudyPacksRoutes from '../../legacy/routes/adminStudyPacks.js';
import adminUsersRoutes from '../../legacy/routes/adminUsers.js';
import authRoutes from '../../legacy/routes/auth.js';
import contactRoutes from '../../legacy/routes/contacts.js';
import flashcardsPublicRoutes from '../../legacy/routes/flashcardsPublic.js';
import mistakeReportsRoutes from '../../legacy/routes/mistakeReports.js';
import pastPapersPublicRoutes from '../../legacy/routes/pastPapersPublic.js';
import promosRoutes from '../../legacy/routes/promos.js';
import publicApiRoutes from '../../legacy/routes/publicApi.js';
import quizRoutes from '../../legacy/routes/quizzes.js';
import siteSettingsRoutes from '../../legacy/routes/siteSettings.js';
import skillQuestRoutes from '../../legacy/routes/skillquest.js';
import studyPacksRoutes from '../../legacy/routes/studyPacks.js';
import subscriptionRoutes from '../../legacy/routes/subscription.js';
import uploadsRoutes from '../../legacy/routes/uploads.js';
import type { ServerModule } from '../types.js';

/**
 * The pre-Sprint-2 API, mounted exactly as `index.js` did (same prefixes, same order) so every
 * endpoint keeps responding identically. Routers move out of here one module at a time; the
 * Stripe webhook is mounted by `app.ts` before the JSON parser and is not part of this list.
 */
const MOUNTS: Array<[string, Router]> = [
  ['/api/contacts', contactRoutes],
  ['/api/admin', adminRoutes],
  ['/api/admin', adminContentRoutes],
  ['/api/admin', adminResourcesRoutes],
  ['/api/admin', adminFlashcardsRoutes],
  ['/api/admin', adminPastPapersRoutes],
  ['/api/admin', adminPromosRoutes],
  ['/api/admin', adminUsersRoutes],
  ['/api/admin', adminReportsRoutes],
  ['/api/admin', adminStudyPacksRoutes],
  ['/api/admin', adminApiKeysRoutes],
  ['/api/v1', publicApiRoutes],
  ['/api/auth', authRoutes],
  ['/api/skillquest', skillQuestRoutes],
  ['/api/quizzes', quizRoutes],
  ['/api/mistake-reports', mistakeReportsRoutes],
  ['/api', uploadsRoutes],
  ['/api', studyPacksRoutes],
  ['/api', promosRoutes],
  ['/api', siteSettingsRoutes],
  ['/api', flashcardsPublicRoutes],
  ['/api', pastPapersPublicRoutes],
  ['/api/subscription', subscriptionRoutes],
];

export const legacyModule: ServerModule = {
  key: 'legacy',
  mount(app: Express) {
    for (const [prefix, router] of MOUNTS) {
      app.use(prefix, router);
    }
    app.get('/api/admin/protected', adminAuth as RequestHandler, (req, res) => {
      res.json({ message: 'This is protected', admin: req.admin });
    });
  },
};
