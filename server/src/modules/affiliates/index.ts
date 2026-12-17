/**
 * `/api/affiliates` — the affiliate programme (#808).
 *
 * Three audiences, as the school referrals module has:
 *
 * - **Anyone** follows a link: `GET /resolve/:code` sets the cookie the sign-up reads.
 * - **A signed-in account** reads the programme, applies, and once approved sees its own code,
 *   totals and referrals — its own, and nothing else.
 * - **`platform_admin`** sees every application, decides them, and can open one company to see
 *   everyone it referred.
 *
 * Referrals are not created here. They are created at sign-up, by `attribute`, from the cookie
 * the visitor arrived with — see `modules/auth/index.ts`.
 */

import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../core/errors/index.js';
import { isFeatureOn } from '../../core/features/index.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { validate } from '../../core/validation/index.js';
import { adminAuth } from '../../legacy/middleware/adminAuth.js';
import { studentAuth } from '../../legacy/middleware/studentAuth.js';
import User from '../../legacy/models/User.js';
import { SchoolOrg } from '../school-hub/model.js';
import type { ServerModule } from '../types.js';
import { Affiliate } from './model.js';
import {
  AFFILIATE_COOKIE,
  ATTRIBUTION_DAYS,
  ELIGIBLE_ROLES,
  activeAffiliate,
  apply,
  applicationFor,
  allReferrals,
  canApply,
  decide,
  listApplications,
  referralsFor,
  reviewReferral,
  schoolAffiliate,
  totalsFor,
  viewApplication,
  viewForAdmin,
} from './service.js';

export const FEATURE = 'affiliates';

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

const learnerId = (req: Request): string =>
  String((req as Request & { student: { id: string } }).student.id);

const applySchema = z.object({
  companyName: z.string().trim().min(2).max(120),
  contactName: z.string().trim().max(120).optional(),
  contactEmail: z.string().trim().email().max(160).optional().or(z.literal('')),
  website: z.string().trim().max(200).optional(),
  country: z.string().trim().max(80).optional(),
  audience: z.string().trim().max(1000).optional(),
  audienceSize: z.string().trim().max(40).optional(),
});

const decisionSchema = z.object({
  decision: z.enum(['approved', 'rejected', 'suspended']),
  reason: z.string().trim().max(500).optional(),
});

const reviewSchema = z.object({ decision: z.enum(['counted', 'rejected']) });
const idParams = z.object({ id: z.string().regex(/^[a-f0-9]{24}$/i, 'not an id') });

export const affiliatesModule: ServerModule = {
  key: 'affiliates',
  feature: FEATURE,
  mount(app, ctx) {
    const router = Router();
    const signedIn = studentAuth as unknown as RequestHandler;
    const admins = adminAuth as unknown as RequestHandler;
    const secure = ctx.config.isProduction;

    // Read off the injected config rather than the ambient environment, so a test can mount this
    // module with the flag on without reaching into `process.env`.
    const featureOn: RequestHandler = (req, res, next) => {
      if (!isFeatureOn(FEATURE, ctx.config.featuresEnabled)) {
        res
          .status(404)
          .json({ code: 'NOT_FOUND', message: 'API route not found', requestId: req.requestId });
        return;
      }
      next();
    };
    router.use(featureOn);

    /**
     * Following a link.
     *
     * Answers whether the code is worth remembering and sets the cookie. It says nothing about
     * *whose* code it is: a stranger has no business learning which company owns which code.
     */
    router.get(
      '/resolve/:code',
      handle(async (req, res) => {
        const affiliate = await activeAffiliate(String(req.params.code));
        if (!affiliate) {
          res.json({ ok: false });
          return;
        }
        res.cookie(AFFILIATE_COOKIE, String(affiliate.code), {
          httpOnly: false,
          sameSite: 'lax',
          secure,
          maxAge: ATTRIBUTION_DAYS * 24 * 60 * 60 * 1000,
          path: '/',
        });
        res.json({ ok: true });
      }),
    );

    /**
     * The programme, for whoever is reading it.
     *
     * Every signed-in role gets this, including students — hiding the programme from the people
     * who cannot join it only means they never learn it exists and never mention it to a parent.
     * `canApply` is what the page uses to decide between a form and an explanation.
     */
    router.get(
      '/me',
      signedIn,
      handle(async (req, res) => {
        const id = learnerId(req);
        const user = (await User.findById(id)
          .select('role isOwner email emailVerified')
          .lean()) as Record<string, unknown> | null;
        const role = user?.isOwner || user?.role === 'admin' ? 'platform_admin' : String(user?.role ?? '');

        // A school is not asked to apply: its row is made the first time it looks (#810).
        let row = await applicationFor(id);
        if (!row && role === 'school_admin') {
          const org = (await SchoolOrg.findOne({ adminId: id }).lean()) as Record<
            string,
            unknown
          > | null;
          row = await schoolAffiliate(
            id,
            org ? { id: String(org._id), name: String(org.name ?? '') } : null,
            { role, email: String(user?.email ?? '') },
          );
        }

        if (!row) {
          res.json({
            eligible: canApply(role),
            eligibleRoles: ELIGIBLE_ROLES,
            emailVerified: user?.emailVerified === true,
            application: null,
            totals: null,
            referrals: [],
          });
          return;
        }

        const approved = String(row.status) === 'approved';
        res.json({
          eligible: canApply(role),
          eligibleRoles: ELIGIBLE_ROLES,
          emailVerified: user?.emailVerified === true,
          application: viewApplication(row),
          totals: approved ? await totalsFor(String(row._id)) : null,
          referrals: approved ? await referralsFor(String(row._id)) : [],
        });
      }),
    );

    router.post(
      '/apply',
      signedIn,
      validate({ body: applySchema }),
      handle(async (req, res) => {
        const id = learnerId(req);
        const user = (await User.findById(id)
          .select('role email isOwner emailVerified')
          .lean()) as Record<string, unknown> | null;
        if (!user) throw AppError.notFound('User not found');
        const role = user.isOwner || user.role === 'admin' ? 'platform_admin' : String(user.role ?? '');

        const row = await apply(
          {
            id,
            role,
            email: String(user.email ?? ''),
            emailVerified: user.emailVerified === true,
          },
          req.body as z.infer<typeof applySchema>,
        );
        res.status(201).json({ application: viewApplication(row) });
      }),
    );

    // --- platform admin -----------------------------------------------------------------------

    router.get(
      '/admin',
      admins,
      handle(async (req, res) => {
        const status = String((req.query as { status?: string }).status ?? '');
        const allowed = ['pending', 'approved', 'rejected', 'suspended'];
        res.json({
          affiliates: await listApplications(
            allowed.includes(status) ? (status as 'pending') : undefined,
          ),
        });
      }),
    );

    /**
     * Everyone referred, across every affiliate.
     *
     * Declared **before** `/admin/:id`, because Express matches in order and `referrals` would
     * otherwise be read as an id — a 400 on a route that is perfectly valid.
     */
    router.get(
      '/admin/referrals/all',
      admins,
      handle(async (_req, res) => {
        res.json({ referrals: await allReferrals() });
      }),
    );

    router.post(
      '/admin/referrals/:id/review',
      admins,
      validate({ params: idParams, body: reviewSchema }),
      handle(async (req, res) => {
        const { decision } = req.body as z.infer<typeof reviewSchema>;
        const admin = (req as Request & { admin?: { id?: string } }).admin ?? {};
        const row = await reviewReferral(String(req.params.id), decision, admin);
        if (!row) throw AppError.notFound('Referral not found');
        res.json({ ok: true });
      }),
    );

    /** One company: what they told us, who decided, and everyone who joined through them. */
    router.get(
      '/admin/:id',
      admins,
      validate({ params: idParams }),
      handle(async (req, res) => {
        const row = (await Affiliate.findById(String(req.params.id)).lean()) as Record<
          string,
          unknown
        > | null;
        if (!row) throw AppError.notFound('Affiliate not found');
        res.json({
          affiliate: viewForAdmin(row),
          totals: await totalsFor(String(row._id)),
          referrals: await referralsFor(String(row._id), 500),
        });
      }),
    );

    router.post(
      '/admin/:id/decision',
      admins,
      validate({ params: idParams, body: decisionSchema }),
      handle(async (req, res) => {
        const { decision, reason } = req.body as z.infer<typeof decisionSchema>;
        const admin = (req as Request & { admin?: { id?: string; email?: string } }).admin ?? {};
        const row = await decide(String(req.params.id), decision, admin, reason);
        if (!row) throw AppError.notFound('Affiliate not found');
        res.json({ affiliate: viewForAdmin(row) });
      }),
    );

    app.use('/api/affiliates', router);
  },
};
