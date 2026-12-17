/**
 * `/api/billing` — the subscription, as its owner sees and controls it (#780).
 *
 *   GET  /api/billing/overview      plan, duration, expiry, renewal, discount, card
 *   GET  /api/billing/invoices      what they have paid, newest first
 *   POST /api/billing/auto-renew    turn renewal off (cancel at period end) or back on
 *   POST /api/billing/cancel        stop at the end of the period they have paid for
 *   POST /api/billing/offer/accept  take the retention discount and stay
 *
 * **Deliberately not behind `requireSubscription`.** The one person who most needs this page is
 * the one whose plan has lapsed, and a paywall in front of the billing screen would lock them out
 * of the means to fix it. Every route is behind sign-in and every route answers about the caller
 * only: no subscription, customer or invoice id is ever read from the request, so there is no id
 * a caller could swap for somebody else's.
 *
 * Cancelling is `cancel_at_period_end`, never an immediate deletion — they paid for the period
 * and they keep it. Nothing here writes entitlement; that stays the webhook's job
 * (`docs/tools/billing.md`), so the worst a bug in this module can do is show the wrong number,
 * not give away a plan.
 */

import { Router } from 'express';
import { z } from 'zod';
import { requireFeature } from '../../core/features/middleware.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { validate } from '../../core/validation/index.js';
import { studentAuth } from '../../legacy/middleware/studentAuth.js';
import { getStripe } from '../../legacy/utils/stripeClient.js';
import type { ServerModule } from '../types.js';
import {
  SWAPPABLE_PLANS,
  acceptOffer,
  changeInterval,
  changePlan,
  invoices,
  overview,
  setAutoRenew,
} from './service.js';
import { defaultTrialDays } from './trial.js';

export const FEATURE = 'billing-centre';

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

const learnerId = (req: Request): string =>
  String((req as Request & { student: { id: string } }).student.id);

const autoRenewSchema = z.object({ enabled: z.boolean() });
const intervalSchema = z.object({ interval: z.enum(['monthly', 'yearly']) });
const planSchema = z.object({
  plan: z.enum(SWAPPABLE_PLANS),
  billing: z.enum(['monthly', 'yearly']),
  subject: z.enum(['maths', 'science']).nullish(),
});
const invoicesQuery = z.object({ limit: z.coerce.number().int().min(1).max(50).optional() });

export const billingModule: ServerModule = {
  key: 'billing',
  feature: FEATURE,
  mount(app) {
    const router = Router();
    const signedIn = studentAuth as unknown as RequestHandler;

    router.use(requireFeature(FEATURE) as RequestHandler, signedIn);

    router.get(
      '/overview',
      handle(async (req, res) => {
        res.json(await overview(learnerId(req), { stripe: getStripe() }));
      }),
    );

    router.get(
      '/invoices',
      validate({ query: invoicesQuery }),
      handle(async (req, res) => {
        const limit = Number((req.query as { limit?: number }).limit) || undefined;
        res.json({ invoices: await invoices(learnerId(req), { stripe: getStripe(), limit }) });
      }),
    );

    router.post(
      '/auto-renew',
      validate({ body: autoRenewSchema }),
      handle(async (req, res) => {
        const { enabled } = req.body as z.infer<typeof autoRenewSchema>;
        res.json(await setAutoRenew(learnerId(req), enabled, { stripe: getStripe() }));
      }),
    );

    /**
     * Cancelling is turning renewal off, said in the words the customer used. Separate from
     * `auto-renew` so the log shows intent: somebody who pressed Cancel is a different event from
     * somebody who flicked a toggle, and that difference is the only signal we get before they go.
     */
    router.post(
      '/cancel',
      handle(async (req, res) => {
        await setAutoRenew(learnerId(req), false, { stripe: getStripe() });
        res.json({ cancelled: true });
      }),
    );

    /**
     * Monthly ↔ yearly. The interval is all the caller gets to say; the price it maps to comes
     * from the environment, so this can never become a way to pick a cheaper plan.
     */
    router.post(
      '/interval',
      validate({ body: intervalSchema }),
      handle(async (req, res) => {
        const { interval } = req.body as z.infer<typeof intervalSchema>;
        res.json(await changeInterval(learnerId(req), interval, { stripe: getStripe() }));
      }),
    );

    /**
     * Change plan on the subscription they already have (#788).
     *
     * Not a second Checkout: that would create a second subscription and bill them twice. The
     * caller names a plan and a period, nothing else — the price those map to comes from the
     * environment.
     */
    router.post(
      '/plan',
      validate({ body: planSchema }),
      handle(async (req, res) => {
        const { plan, billing, subject } = req.body as z.infer<typeof planSchema>;
        res.json(
          await changePlan(learnerId(req), { plan, billing, subject: subject ?? null }, { stripe: getStripe() }),
        );
      }),
    );

    router.post(
      '/offer/accept',
      handle(async (req, res) => {
        res.json(await acceptOffer(learnerId(req), { stripe: getStripe() }));
      }),
    );

    // Public: how long the free trial is, so the pricing page and banners never hard-code it (#1305).
    app.get('/api/billing/trial', (_req, res) => {
      res.json({ days: defaultTrialDays() });
    });
    app.use('/api/billing', router);
  },
};
