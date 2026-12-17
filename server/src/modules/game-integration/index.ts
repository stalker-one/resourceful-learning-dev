/**
 * Game integration (#993): an external game linked to RL student accounts.
 *
 * The game's server — with an API key carrying the `game` scope, sent as `x-api-key`:
 *   GET  /api/v1/game/config             the game's name, the sign-in and sign-up links, the XP rules
 *   POST /api/v1/game/token              { code, redirectUri } → a student token (one use per code)
 *   GET  /api/v1/game/me                 Authorization: Bearer <student token> → id, display name, XP
 *   GET  /api/v1/game/xp                 Bearer → total XP and what is left under the caps
 *   POST /api/v1/game/xp                 Bearer, { gameId, correctAnswers, totalQuestions? } → XP added once
 *
 * The student, on RL (their own session):
 *   GET  /api/game/authorize?redirectUri=   the game's name, and whether the address is allowed
 *   POST /api/game/authorize                { redirectUri, state? } → where to send them, with a one-time code
 *
 * The game integration screen — an admin (`admin_token`) or a game developer (`game_dev_token`):
 *   GET    /api/game-console/me                 who is signed in, as which role
 *   POST   /api/game-console/login | logout     the game developer's own login
 *   GET    /api/game-console/overview           settings, keys, test accounts (and, for admins, developer logins)
 *   PATCH  /api/game-console/settings           admins: everything; developers: the redirect addresses only
 *   POST   /api/game-console/keys               a `game` key (shown once) · POST …/keys/:id/revoke
 *   POST   /api/game-console/test-accounts      a test student (password shown once) · DELETE …/:id
 *   POST   /api/game-console/developers         admins: a developer login (password shown once) · DELETE …/:id
 */

import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { authOf, requireAuth, requireRole } from '../../core/auth/middleware.js';
import { AppError } from '../../core/errors/index.js';
import { requireFeature } from '../../core/features/middleware.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { validate } from '../../core/validation/index.js';
import { apiKeyAuth, generateApiKey } from '../../legacy/middleware/apiKeyAuth.js';
import ApiKey from '../../legacy/models/ApiKey.js';
import type { ServerModule } from '../types.js';
import { loginBody as studentLoginBody, PARENT_REQUIRED_UNDER, signInStudent, signUpStudent, signupBody } from './nativeAuth.js';
import {
  capsFor,
  createCode,
  createDeveloper,
  createTestAccount,
  deleteDeveloper,
  deleteTestAccount,
  DEV_COOKIE,
  DEV_TTL_HOURS,
  developerFromToken,
  getSettings,
  isAcceptableRedirect,
  issueStudentToken,
  listDevelopers,
  listTestAccounts,
  loginDeveloper,
  profileOf,
  redeemCode,
  redirectAllowed,
  rulesOf,
  signupUrlOf,
  awardXp,
  verifyStudentToken,
  xpSummary,
} from './service.js';

export const FEATURE = 'game-integration';
export const GAME_SCOPE = 'game';

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

const tokenBody = z.object({
  code: z.string().trim().min(10).max(200),
  redirectUri: z.string().trim().min(1).max(400),
});
const xpBody = z.object({
  gameId: z.string().trim().min(1).max(128),
  correctAnswers: z.coerce.number().int().min(0).max(1000).default(0),
  totalQuestions: z.coerce.number().int().min(0).max(1000).default(0),
});
const authorizeQuery = z.object({ redirectUri: z.string().trim().min(1).max(400) });
const authorizeBody = z.object({
  redirectUri: z.string().trim().min(1).max(400),
  state: z.string().max(500).optional().default(''),
});
const rulesBody = z.object({
  xpPerGame: z.number().int().min(0).max(1000),
  xpPerCorrectAnswer: z.number().int().min(0).max(1000),
  maxXpPerGame: z.number().int().min(0).max(10000),
  dailyCap: z.number().int().min(0).max(100000),
  weeklyCap: z.number().int().min(0).max(1000000),
});
const settingsBody = z.object({
  gameName: z.string().trim().min(1).max(80).optional(),
  redirectUris: z.array(z.string().trim().min(1).max(400)).max(20).optional(),
  signupUrl: z.string().trim().max(400).optional(),
  tokenTtlHours: z.number().int().min(1).max(24 * 90).optional(),
  rules: rulesBody.optional(),
});
const keyBody = z.object({ name: z.string().trim().min(1).max(80) });
const developerBody = z.object({
  email: z.string().trim().email().max(200),
  name: z.string().trim().max(120).optional().default(''),
});
const loginBody = z.object({ email: z.string().trim().min(1).max(200), password: z.string().min(1).max(200) });
const idParams = z.object({ id: z.string().regex(/^[a-f0-9]{24}$/i, 'not an id') });

type Console = { role: 'admin' | 'developer'; id: string; email: string };

function consoleOf(res: Response): Console {
  return res.locals.gameConsole as Console;
}

function bearer(req: Request): string {
  const header = req.get('authorization') || '';
  return header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
}

function apiClientId(req: Request): string {
  return String((req as unknown as { apiClient?: { id?: string } }).apiClient?.id ?? '');
}

function keyView(k: { _id: unknown; name: string; prefix: string; scopes?: string[]; active?: boolean; revokedAt?: Date | null; lastUsedAt?: Date | null; createdAt?: Date }) {
  return {
    id: String(k._id),
    name: k.name,
    prefix: k.prefix,
    active: Boolean(k.active) && !k.revokedAt,
    lastUsedAt: k.lastUsedAt ?? null,
    createdAt: k.createdAt ?? null,
  };
}

export const gameIntegrationModule: ServerModule = {
  key: 'game-integration',
  feature: FEATURE,
  mount(app, ctx) {
    const secret = ctx.config.jwtSecret;
    const clientUri = (ctx.config.clientUri || '').replace(/\/$/, '');
    const featureOn: RequestHandler = requireFeature(FEATURE);
    const secure = process.env.NODE_ENV === 'production';

    // —— the game's server ——

    const game = Router();
    // The legacy middleware is plain JS; its scope parameter is typed from its `null` default.
    const gameKey = (apiKeyAuth as unknown as (scope: string) => RequestHandler)(GAME_SCOPE);
    game.use(featureOn, gameKey);

    /** The student a request is about, from its bearer token, for this game only. */
    const studentOfRequest = (req: Request) => verifyStudentToken(bearer(req), apiClientId(req), secret);

    game.get(
      '/config',
      handle(async (_req, res) => {
        const settings = await getSettings();
        res.json({
          gameName: settings.gameName,
          signInUrl: `${clientUri}/game/authorize`,
          signupUrl: signupUrlOf(settings, clientUri),
          redirectUris: settings.redirectUris,
          tokenTtlHours: settings.tokenTtlHours,
          xpRules: rulesOf(settings),
          // Sign-in and sign-up on the game's own screens (#1169).
          nativeAuth: { login: '/api/v1/game/login', signup: '/api/v1/game/signup', parentEmailUnderAge: PARENT_REQUIRED_UNDER },
        });
      }),
    );

    /** The same answer as the code swap: a token for this game, and the student. */
    const signedIn = async (userId: string, req: Request) => {
      const settings = await getSettings();
      return {
        accessToken: issueStudentToken(userId, apiClientId(req), settings.tokenTtlHours, secret),
        tokenType: 'Bearer',
        expiresIn: settings.tokenTtlHours * 3600,
        student: await profileOf(userId),
      };
    };

    game.post(
      '/login',
      validate({ body: studentLoginBody }),
      handle(async (req, res) => {
        const userId = await signInStudent(ctx.cache, req.body as z.infer<typeof studentLoginBody>);
        res.json(await signedIn(userId, req));
      }),
    );

    game.post(
      '/signup',
      validate({ body: signupBody }),
      handle(async (req, res) => {
        const settings = await getSettings();
        const userId = await signUpStudent(ctx.mailer, clientUri || 'http://localhost:5173', settings.gameName, req.body as z.infer<typeof signupBody>);
        res.status(201).json(await signedIn(userId, req));
      }),
    );

    game.post(
      '/token',
      validate({ body: tokenBody }),
      handle(async (req, res) => {
        const { code, redirectUri } = req.body as z.infer<typeof tokenBody>;
        const userId = await redeemCode(code, redirectUri);
        if (!userId) throw new AppError('GAME_CODE_INVALID', 400, 'That sign-in code is expired, already used or for another address');
        const settings = await getSettings();
        res.json({
          accessToken: issueStudentToken(userId, apiClientId(req), settings.tokenTtlHours, secret),
          tokenType: 'Bearer',
          expiresIn: settings.tokenTtlHours * 3600,
          student: await profileOf(userId),
        });
      }),
    );

    game.get(
      '/me',
      handle(async (req, res) => {
        res.json({ student: await profileOf(studentOfRequest(req)) });
      }),
    );

    game.get(
      '/xp',
      handle(async (req, res) => {
        const userId = studentOfRequest(req);
        const settings = await getSettings();
        res.json({ xp: await xpSummary(userId), caps: await capsFor(userId, rulesOf(settings)) });
      }),
    );

    game.post(
      '/xp',
      validate({ body: xpBody }),
      handle(async (req, res) => {
        const userId = studentOfRequest(req);
        const body = req.body as z.infer<typeof xpBody>;
        const rules = rulesOf(await getSettings());
        const award = await awardXp({ ...body, userId, apiKeyId: apiClientId(req) }, rules);
        res.status(award.duplicate ? 200 : 201).json({
          ...award,
          xp: await xpSummary(userId),
          caps: await capsFor(userId, rules),
        });
      }),
    );

    app.use('/api/v1/game', game);

    // —— the student, signing in to the game ——

    const student = Router();
    const authed: RequestHandler = requireAuth({ config: ctx.config, cache: ctx.cache });

    student.get(
      '/authorize',
      featureOn,
      validate({ query: authorizeQuery }),
      handle(async (req, res) => {
        const { redirectUri } = req.query as z.infer<typeof authorizeQuery>;
        const settings = await getSettings();
        res.json({ gameName: settings.gameName, allowed: redirectAllowed(settings, redirectUri) });
      }),
    );

    student.post(
      '/authorize',
      featureOn,
      authed,
      requireRole('student'),
      validate({ body: authorizeBody }),
      handle(async (req, res) => {
        const { redirectUri, state } = req.body as z.infer<typeof authorizeBody>;
        const settings = await getSettings();
        if (!redirectAllowed(settings, redirectUri)) {
          throw new AppError('GAME_REDIRECT_NOT_ALLOWED', 400, 'The game asked to send you to an address it has not registered');
        }
        const code = await createCode(authOf(res).userId, redirectUri);
        const target = new URL(redirectUri);
        target.searchParams.set('code', code);
        if (state) target.searchParams.set('state', state);
        res.json({ redirectTo: target.toString() });
      }),
    );

    app.use('/api/game', student);

    // —— the game integration screen ——

    const screen = Router();
    screen.use(featureOn);

    /** An admin's cookie, or else an active game developer's: who is using the screen. */
    const consoleAuth: RequestHandler = (req, res, next) => {
      const adminToken = (req as unknown as { cookies?: Record<string, string> }).cookies?.admin_token;
      if (adminToken) {
        try {
          const claims = jwt.verify(adminToken, secret) as { userId?: string; email?: string };
          res.locals.gameConsole = { role: 'admin', id: String(claims.userId ?? ''), email: String(claims.email ?? '') };
          next();
          return;
        } catch {
          // fall through to the developer cookie
        }
      }
      const devToken = (req as unknown as { cookies?: Record<string, string> }).cookies?.[DEV_COOKIE];
      if (!devToken) {
        next(new AppError('UNAUTHORIZED', 401, 'Sign in first'));
        return;
      }
      developerFromToken(devToken, secret)
        .then((dev) => {
          if (!dev) throw new AppError('UNAUTHORIZED', 401, 'Sign in first');
          res.locals.gameConsole = { role: 'developer', id: dev.id, email: dev.email };
          next();
        })
        .catch(next);
    };
    const adminsOnly: RequestHandler = (_req, res, next) => {
      if (consoleOf(res).role !== 'admin') {
        next(new AppError('FORBIDDEN', 403, 'Only an RL admin can do that'));
        return;
      }
      next();
    };

    screen.post(
      '/login',
      validate({ body: loginBody }),
      handle(async (req, res) => {
        const { email, password } = req.body as z.infer<typeof loginBody>;
        const { token, developer } = await loginDeveloper(email, password, secret);
        res.cookie(DEV_COOKIE, token, {
          httpOnly: true,
          sameSite: 'lax',
          secure,
          path: '/api/game-console',
          maxAge: DEV_TTL_HOURS * 3600 * 1000,
        });
        res.json({ role: 'developer', developer });
      }),
    );

    screen.post(
      '/logout',
      handle(async (_req, res) => {
        res.clearCookie(DEV_COOKIE, { path: '/api/game-console' });
        res.json({ success: true });
      }),
    );

    screen.get(
      '/me',
      consoleAuth,
      handle(async (_req, res) => {
        res.json(consoleOf(res));
      }),
    );

    screen.get(
      '/overview',
      consoleAuth,
      handle(async (_req, res) => {
        const who = consoleOf(res);
        const settings = await getSettings();
        const keys = await ApiKey.find({ scopes: GAME_SCOPE }).sort({ createdAt: -1 }).lean();
        res.json({
          role: who.role,
          apiBase: `${clientUri}/api/v1/game`,
          signInUrl: `${clientUri}/game/authorize`,
          settings: {
            gameName: settings.gameName,
            redirectUris: settings.redirectUris,
            signupUrl: settings.signupUrl,
            signupUrlInUse: signupUrlOf(settings, clientUri),
            tokenTtlHours: settings.tokenTtlHours,
            rules: rulesOf(settings),
          },
          keys: keys.map(keyView),
          testAccounts: await listTestAccounts(),
          developers: who.role === 'admin' ? await listDevelopers() : [],
        });
      }),
    );

    screen.patch(
      '/settings',
      consoleAuth,
      validate({ body: settingsBody }),
      handle(async (req, res) => {
        const who = consoleOf(res);
        const body = req.body as z.infer<typeof settingsBody>;
        const settings = await getSettings();
        const adminFields = ['gameName', 'signupUrl', 'tokenTtlHours', 'rules'] as const;
        if (who.role !== 'admin' && adminFields.some((field) => body[field] !== undefined)) {
          throw new AppError('FORBIDDEN', 403, 'Only an RL admin can change that; the redirect addresses are yours to edit');
        }
        if (body.redirectUris) {
          const bad = body.redirectUris.find((uri) => !isAcceptableRedirect(uri));
          if (bad) throw AppError.badRequest('GAME_REDIRECT_INVALID', `${bad} must be an https address (or http://localhost)`);
          settings.redirectUris = [...new Set(body.redirectUris)];
        }
        if (body.signupUrl !== undefined) {
          if (body.signupUrl && !/^https?:\/\//.test(body.signupUrl)) {
            throw AppError.badRequest('GAME_SIGNUP_INVALID', 'The sign-up link must start with https://');
          }
          settings.signupUrl = body.signupUrl;
        }
        if (body.gameName !== undefined) settings.gameName = body.gameName;
        if (body.tokenTtlHours !== undefined) settings.tokenTtlHours = body.tokenTtlHours;
        if (body.rules) settings.rules = body.rules;
        await settings.save();
        res.json({ ok: true });
      }),
    );

    screen.post(
      '/keys',
      consoleAuth,
      validate({ body: keyBody }),
      handle(async (req, res) => {
        const { name } = req.body as z.infer<typeof keyBody>;
        const { raw, prefix, hash } = generateApiKey();
        const doc = await ApiKey.create({ name, prefix, hash, scopes: [GAME_SCOPE], createdBy: consoleOf(res).email || consoleOf(res).role });
        res.status(201).json({ ...keyView(doc.toObject()), key: raw });
      }),
    );

    screen.post(
      '/keys/:id/revoke',
      consoleAuth,
      validate({ params: idParams }),
      handle(async (req, res) => {
        const { id } = req.params as z.infer<typeof idParams>;
        // Only game keys: the screen never touches a key made for anything else.
        const done = await ApiKey.updateOne({ _id: id, scopes: GAME_SCOPE }, { $set: { active: false, revokedAt: new Date() } });
        if (!done.matchedCount) throw AppError.notFound('Key not found');
        res.json({ ok: true });
      }),
    );

    screen.post(
      '/test-accounts',
      consoleAuth,
      handle(async (_req, res) => {
        res.status(201).json(await createTestAccount(consoleOf(res).email || consoleOf(res).role));
      }),
    );

    screen.delete(
      '/test-accounts/:id',
      consoleAuth,
      validate({ params: idParams }),
      handle(async (req, res) => {
        const { id } = req.params as z.infer<typeof idParams>;
        if (!(await deleteTestAccount(id))) throw AppError.notFound('Test account not found');
        res.status(204).send();
      }),
    );

    screen.post(
      '/developers',
      consoleAuth,
      adminsOnly,
      validate({ body: developerBody }),
      handle(async (req, res) => {
        const { email, name } = req.body as z.infer<typeof developerBody>;
        res.status(201).json(await createDeveloper(email, name, consoleOf(res).email || 'admin'));
      }),
    );

    screen.delete(
      '/developers/:id',
      consoleAuth,
      adminsOnly,
      validate({ params: idParams }),
      handle(async (req, res) => {
        const { id } = req.params as z.infer<typeof idParams>;
        if (!(await deleteDeveloper(id))) throw AppError.notFound('Developer login not found');
        res.status(204).send();
      }),
    );

    app.use('/api/game-console', screen);
  },
};
