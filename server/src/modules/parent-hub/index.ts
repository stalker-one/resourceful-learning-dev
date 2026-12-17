/**
 * `/api/parent` — Parent Hub children API (docs/tools/parent-hub.md, #314 / #318).
 *
 * Creates real student accounts linked via `familyOwnerId`, stores learning settings on
 * `ParentChild`, switches the browser session into a child with cookie hand-off, and restores
 * the parent via `rl_parent_return` (no password).
 */

import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import {
  hashPassword,
  revokeAllForUser,
  setLegacyCookie,
  setSessionCookies,
  signAccessToken,
  startSession,
  verifyPassword,
} from '../../core/auth/index.js';
import { authOf, requireAuth, requireRole } from '../../core/auth/middleware.js';
import type { Config } from '../../core/config/index.js';
import { AppError } from '../../core/errors/index.js';
import { requireFeature } from '../../core/features/middleware.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { validate } from '../../core/validation/index.js';
import { resolveSubscriptionAccess } from '../../legacy/utils/complimentaryAccess.js';
import User from '../../legacy/models/User.js';
import type { Role, SessionUser } from '../../types/index.js';
import type { ModuleContext, ServerModule } from '../types.js';
import {
  ParentChild,
  toDetail,
  toSummary,
  type ChildMode,
  type ParentChildDoc,
  type ParentChildHydrated,
} from './model.js';
import { familyChildLimit, parentChildLimit } from '../../core/accountPlans/config.js';
import { ensureStudentIdentity } from '../../core/identity/index.js';
import { applyDetail, applyStats, learnerStatsFor } from './progress.js';
import { addStudyMinutes } from './studyTime.js';
import { readRevisionPlans, revisionPlansBodySchema, saveRevisionPlans, type RevisionPlan } from './revisionPlans.js';
import { familyChildEmail, generateTemporaryPassword, suggestUsername } from './tempPassword.js';

export const FEATURE = 'parent-hub';

/** Set when a parent opens a child session; consumed by POST /session/return. */
export const PARENT_RETURN_COOKIE = 'rl_parent_return';
const PARENT_RETURN_TTL = '12h';
const PARENT_RETURN_MS = 12 * 60 * 60 * 1000;

const modeEnum = z.enum(['supervised', 'independent']);
const childPasswordSchema = z
  .string()
  .min(4, 'Use at least 4 characters.')
  .max(64, 'Keep the password under 64 characters.');

const createChildSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(40),
  /** Parent-chosen password the child uses after picking their name (IXL-style). */
  password: childPasswordSchema,
  yearGroup: z.string().trim().min(1, 'Choose a year group.').max(40),
  mode: modeEnum.default('supervised'),
  weeklyGoalMinutes: z.coerce.number().int().min(30).max(20 * 60),
});

const patchChildSchema = z
  .object({
    name: z.string().trim().min(1).max(40).optional(),
    /** Optional recovery email for older children; null clears back to the family address. */
    email: z.string().trim().email().max(200).nullable().optional(),
    yearGroup: z.string().trim().min(1).max(40).optional(),
    mode: modeEnum.optional(),
    weeklyGoalMinutes: z.coerce.number().int().min(30).max(20 * 60).optional(),
    username: z.string().trim().min(2).max(32).optional(),
    allowFriendRequests: z.boolean().optional(),
  })
  .strict();

const setPasswordSchema = z.object({
  /** When omitted, a temporary password is generated and returned once. */
  password: childPasswordSchema.optional(),
});

const switchSessionSchema = z.object({
  password: z.string().min(1, 'Enter their password.'),
});

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

function secretsOf(config: Config) {
  return {
    access: config.auth.accessSecret ?? config.jwtSecret,
    refresh: config.auth.refreshSecret ?? config.jwtSecret,
  };
}

function deviceOf(req: Request) {
  return { ip: req.ip, userAgent: req.get('user-agent') ?? undefined };
}

function publicUser(user: {
  _id: { toString: () => string };
  email: string;
  name?: string | null;
  role?: string | null;
  emailVerified?: boolean | null;
}): SessionUser {
  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name ?? '',
    role: (user.role as Role) || 'student',
    schoolId: 'default',
    // A child account made by a parent has an address the parent chose, not one anybody proved.
    emailVerified: user.emailVerified === true,
  };
}

async function issueSessionFor(
  res: Response,
  req: Request,
  ctx: ModuleContext,
  user: SessionUser,
  deviceHint?: string,
): Promise<void> {
  const secrets = secretsOf(ctx.config);
  const device = deviceOf(req);
  const { familyId, refresh } = await startSession(user.id, {
    pepper: secrets.refresh,
    refreshTtl: ctx.config.auth.refreshTtl,
    device: {
      ip: device.ip,
      userAgent: (deviceHint || device.userAgent || '').slice(0, 200) || undefined,
    },
    // Browser-only flow (a parent signing a linked child in on the website) — the website's own
    // surface, so this is never evicted by, or evicts, a mobile session (#mobile-token-auth).
    clientType: 'web',
    singleDevice: ctx.config.auth.singleDevice,
    cache: ctx.cache,
  });
  const access = signAccessToken(
    {
      sub: user.id,
      role: user.role,
      schoolId: user.schoolId,
      fam: familyId,
      email: user.email,
    },
    secrets.access,
    ctx.config.auth.accessTtl,
  );
  const secure = ctx.config.isProduction;
  setSessionCookies(
    res,
    { access, refresh: refresh.token },
    {
      secure,
      accessTtl: ctx.config.auth.accessTtl,
      refreshTtl: ctx.config.auth.refreshTtl,
    },
  );
  setLegacyCookie(
    res,
    jwt.sign({ id: user.id, email: user.email }, ctx.config.jwtSecret, { expiresIn: '7d' }),
    { secure, ttl: '7d' },
  );
}

function setParentReturnCookie(
  res: Response,
  ctx: ModuleContext,
  parentId: string,
  childId: string,
): void {
  const token = jwt.sign(
    { purpose: 'parent-return', parentId, childId },
    ctx.config.jwtSecret,
    { expiresIn: PARENT_RETURN_TTL },
  );
  res.cookie(PARENT_RETURN_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: ctx.config.isProduction,
    path: '/',
    maxAge: PARENT_RETURN_MS,
  });
}

function clearParentReturnCookie(res: Response, secure: boolean): void {
  res.clearCookie(PARENT_RETURN_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
  });
}

async function issueChildSession(
  res: Response,
  req: Request,
  ctx: ModuleContext,
  user: SessionUser,
  switchedFromParentId: string,
): Promise<void> {
  // Switching into a child is a sign-in to that child's account, so it follows the same
  // one-session rule (#481). A rule this path ignored would be a way around it.
  await issueSessionFor(
    res,
    req,
    ctx,
    user,
    // Audit hint until a dedicated switchedFromParentId field lands with RBAC (#29).
    `parent-switch:${switchedFromParentId} ${req.get('user-agent') || ''}`,
  );
  setParentReturnCookie(res, ctx, switchedFromParentId, user.id);
}

// Returns the document, not the plain shape: every caller that loads a link by id does so in
// order to change it, and `ParentChildDoc` has no `save()` on it.
async function loadOwnedLink(
  parentId: string,
  childUserId: string,
): Promise<ParentChildHydrated> {
  if (!isValidObjectId(childUserId)) {
    throw new AppError('PARENT_HUB_CHILD_NOT_FOUND', 404, 'Child not found.');
  }
  const link = await ParentChild.findOne({ parentId, userId: childUserId });
  if (!link) throw new AppError('PARENT_HUB_CHILD_NOT_FOUND', 404, 'Child not found.');
  return link;
}

export const parentHubModule: ServerModule = {
  key: 'parent-hub',
  feature: FEATURE,
  mount(app, ctx) {
    const authed: RequestHandler = requireAuth({ config: ctx.config, cache: ctx.cache });
    const parentOnly: RequestHandler = requireRole('parent');

    // Child sessions (not parents) call this — keep it off the parent-only router.
    // Auth only: `parent-hub` is role-gated to parents, so requireFeature would 404 students.
    const returnRouter = Router();
    returnRouter.use(authed);
    returnRouter.post(
      '/session/return',
      handle(async (req, res) => {
        const { userId: childId } = authOf(res);
        const raw = String(req.cookies?.[PARENT_RETURN_COOKIE] || '');
        if (!raw) {
          throw new AppError(
            'PARENT_HUB_RETURN_UNAVAILABLE',
            401,
            'This child session was not opened from a parent account.',
          );
        }
        let payload: { purpose?: string; parentId?: string; childId?: string };
        try {
          payload = jwt.verify(raw, ctx.config.jwtSecret) as typeof payload;
        } catch {
          clearParentReturnCookie(res, ctx.config.isProduction);
          throw new AppError(
            'PARENT_HUB_RETURN_UNAVAILABLE',
            401,
            'The parent return link has expired. Sign in as the parent instead.',
          );
        }
        if (
          payload.purpose !== 'parent-return'
          || !payload.parentId
          || !payload.childId
          || payload.childId !== childId
        ) {
          clearParentReturnCookie(res, ctx.config.isProduction);
          throw new AppError(
            'PARENT_HUB_RETURN_UNAVAILABLE',
            401,
            'This child session was not opened from a parent account.',
          );
        }
        const link = await ParentChild.findOne({ parentId: payload.parentId, userId: childId }).lean();
        if (!link) {
          clearParentReturnCookie(res, ctx.config.isProduction);
          throw new AppError('PARENT_HUB_CHILD_NOT_FOUND', 404, 'Child not found.');
        }
        const parentUser = await User.findById(payload.parentId);
        if (!parentUser || parentUser.role !== 'parent') {
          clearParentReturnCookie(res, ctx.config.isProduction);
          throw new AppError(
            'PARENT_HUB_RETURN_UNAVAILABLE',
            401,
            'The parent account is no longer available.',
          );
        }
        await issueSessionFor(res, req, ctx, publicUser(parentUser));
        clearParentReturnCookie(res, ctx.config.isProduction);
        res.json({ redirectTo: '/parent' });
      }),
    );
    app.use('/api/parent', returnRouter);

    const router = Router();
    router.use(authed, parentOnly, requireFeature(FEATURE));

    router.get(
      '/children',
      handle(async (req, res) => {
        const { userId: parentId } = authOf(res);
        const links = await ParentChild.find({ parentId }).sort({ createdAt: 1 }).lean();
        const userIds = links.map((link) => link.userId);
        const users = userIds.length
          ? await User.find({ _id: { $in: userIds } }).select('name email').lean()
          : [];
        const byId = new Map(users.map((user) => [String(user._id), user]));
        const ids = links.map((link) => String(link.userId));
        const stats = await learnerStatsFor(ids);
        const children = links.map((link) =>
          applyStats(toSummary(link as ParentChildDoc, byId.get(String(link.userId)) || {}), stats.get(String(link.userId))),
        );
        res.json({ children });
      }),
    );

    router.post(
      '/children',
      validate({ body: createChildSchema }),
      handle(async (req, res) => {
        const { userId: parentId } = authOf(res);
        const parent = await User.findById(parentId)
          .select('email role isOwner familyOwnerId hasActiveSubscription subscriptionPlan subscriptionSubject subscriptionExpiresAt')
          .lean();
        const access = await resolveSubscriptionAccess(parent, { User });
        const maxChildren = access.plan === 'family-access' ? familyChildLimit() : parentChildLimit();
        const childCount = await ParentChild.countDocuments({ parentId });
        if (childCount >= maxChildren) {
          throw new AppError(
            'PARENT_CHILD_LIMIT',
            403,
            maxChildren === 1
              ? 'This plan includes one child. Upgrade to Family Access to add another.'
              : `Family Access includes up to ${maxChildren} children.`,
          );
        }
        const body = req.body as z.infer<typeof createChildSchema>;
        const username = suggestUsername(body.name);
        let email = familyChildEmail(parentId, username);
        if (await User.findOne({ email }).select('_id').lean()) {
          email = familyChildEmail(parentId, `${username}.${Date.now().toString(36).slice(-4)}`);
        }

        const childUser = await User.create({
          email,
          name: body.name.trim(),
          password_hash: await hashPassword(body.password),
          role: 'student',
          familyOwnerId: parentId,
          hasActiveSubscription: false,
          subscriptionPlan: null,
        });
        try {
          await ensureStudentIdentity(childUser);
        } catch (err) {
          await User.deleteOne({ _id: childUser._id });
          throw err;
        }

        const link = await ParentChild.create({
          parentId,
          userId: childUser._id,
          yearGroup: body.yearGroup,
          keyStage: '',
          mode: body.mode as ChildMode,
          weeklyGoalMinutes: body.weeklyGoalMinutes,
          username,
        });

        res.status(201).json({
          ...toSummary(link as ParentChildDoc, childUser),
          // Echo once so the parent can confirm what they set (never returned again).
          temporaryPassword: body.password,
        });
      }),
    );

    router.get(
      '/children/:id',
      handle(async (req, res) => {
        const { userId: parentId } = authOf(res);
        const link = await loadOwnedLink(parentId, String(req.params.id));
        const user = await User.findById(link.userId).select('name email').lean();
        if (!user) throw new AppError('PARENT_HUB_CHILD_NOT_FOUND', 404, 'Child not found.');
        const stats = await learnerStatsFor([String(link.userId)], new Date(), { homework: true });
        res.json(applyDetail(toDetail(link, user), stats.get(String(link.userId))));
      }),
    );

    router.patch(
      '/children/:id',
      validate({ body: patchChildSchema }),
      handle(async (req, res) => {
        const { userId: parentId } = authOf(res);
        const link = await loadOwnedLink(parentId, String(req.params.id));
        const body = req.body as z.infer<typeof patchChildSchema>;
        const childUser = await User.findById(link.userId);
        if (!childUser) throw new AppError('PARENT_HUB_CHILD_NOT_FOUND', 404, 'Child not found.');

        if (body.name !== undefined) childUser.name = body.name;
        if (body.email !== undefined) {
          const nextEmail = body.email?.trim().toLowerCase() || '';
          if (!nextEmail) {
            // Back to the internal family address — children do not need a mailbox.
            childUser.email = familyChildEmail(parentId, link.username || suggestUsername(childUser.name || 'learner'));
          } else if (nextEmail !== childUser.email) {
            const taken = await User.findOne({ email: nextEmail }).select('_id').lean();
            if (taken) throw new AppError('PARENT_HUB_EMAIL_TAKEN', 409, 'That email is already in use.');
            childUser.email = nextEmail;
          }
        }
        await childUser.save();

        if (body.yearGroup !== undefined) link.yearGroup = body.yearGroup;
        if (body.mode !== undefined) link.mode = body.mode;
        if (body.weeklyGoalMinutes !== undefined) link.weeklyGoalMinutes = body.weeklyGoalMinutes;
        if (body.username !== undefined) link.username = body.username.trim().toLowerCase();
        if (body.allowFriendRequests !== undefined) {
          link.allowFriendRequests = body.allowFriendRequests;
          childUser.friendRequestsEnabled = body.allowFriendRequests;
          await childUser.save();
        }
        await link.save();

        res.json(toSummary(link, childUser));
      }),
    );

    router.delete(
      '/children/:id',
      handle(async (req, res) => {
        const { userId: parentId } = authOf(res);
        const link = await loadOwnedLink(parentId, String(req.params.id));
        const childId = link.userId.toString();
        await ParentChild.deleteOne({ _id: link._id });
        await revokeAllForUser(childId, ctx.cache).catch(() => undefined);
        await User.deleteOne({ _id: link.userId, familyOwnerId: parentId });
        res.status(204).send();
      }),
    );

    router.post(
      '/children/:id/password',
      validate({ body: setPasswordSchema }),
      handle(async (req, res) => {
        const { userId: parentId } = authOf(res);
        const link = await loadOwnedLink(parentId, String(req.params.id));
        const childUser = await User.findById(link.userId);
        if (!childUser) throw new AppError('PARENT_HUB_CHILD_NOT_FOUND', 404, 'Child not found.');
        const body = req.body as z.infer<typeof setPasswordSchema>;
        const temporaryPassword = body.password ?? generateTemporaryPassword();
        childUser.password_hash = await hashPassword(temporaryPassword);
        await childUser.save();
        await revokeAllForUser(childUser._id.toString(), ctx.cache).catch(() => undefined);
        res.json({ temporaryPassword });
      }),
    );

    router.post(
      '/children/:id/session',
      validate({ body: switchSessionSchema }),
      handle(async (req, res) => {
        const { userId: parentId } = authOf(res);
        const link = await loadOwnedLink(parentId, String(req.params.id));
        const childUser = await User.findById(link.userId);
        if (!childUser) throw new AppError('PARENT_HUB_CHILD_NOT_FOUND', 404, 'Child not found.');
        const body = req.body as z.infer<typeof switchSessionSchema>;
        const ok = await verifyPassword(body.password, childUser.password_hash);
        if (!ok) {
          throw new AppError('PARENT_HUB_BAD_PASSWORD', 401, 'That password is not right. Try again.');
        }

        await issueChildSession(res, req, ctx, publicUser(childUser), parentId);
        const redirectTo = '/skill-quest';
        res.json({
          redirectTo,
          yearGroup: link.yearGroup,
          keyStage: link.keyStage || '',
          allowFriendRequests: link.allowFriendRequests !== false,
        });
      }),
    );

    app.use('/api/parent', router);

    // Learner routes: signed in, and each handler checks for a student. Not `requireFeature`:
    // `parent-hub` is role-gated to parents, so it answered every student 404 and no study time
    // was ever recorded (#1130).
    const study = Router();
    study.use(authed);
    study.post(
      '/study-time',
      validate({
        body: z.object({
          seconds: z.coerce.number().int().min(1).max(60 * 60),
        }),
      }),
      handle(async (req, res) => {
        const { userId, role } = authOf(res);
        if (role !== 'student') {
          throw new AppError('LEARNING_STUDY_TIME_FORBIDDEN', 403, 'Only a learner session can record study time.');
        }
        const seconds = Number((req.body as { seconds: number }).seconds);
        const minutes = await addStudyMinutes(userId, seconds / 60);
        res.json({ minutes });
      }),
    );

    /** The student's Revision Planner, so it follows them and their parent can see it (#1130). */
    const learnerOnly = (res: Response) => {
      const { userId, role } = authOf(res);
      if (role !== 'student') {
        throw new AppError('LEARNING_PLANNER_FORBIDDEN', 403, 'Only a learner session has a Revision Planner.');
      }
      return userId;
    };
    study.get(
      '/revision-plans',
      handle(async (_req, res) => {
        res.json(await readRevisionPlans(learnerOnly(res)));
      }),
    );
    study.put(
      '/revision-plans',
      validate({ body: revisionPlansBodySchema }),
      handle(async (req, res) => {
        const userId = learnerOnly(res);
        const { plans } = req.body as { plans: RevisionPlan[] };
        // One entry per id: a double tap or a merge must not store the same session twice.
        const unique = [...new Map(plans.map((plan) => [plan.id, plan])).values()];
        const updatedAt = await saveRevisionPlans(userId, unique);
        res.json({ updatedAt, count: unique.length });
      }),
    );
    app.use('/api/learning', study);
  },
};
