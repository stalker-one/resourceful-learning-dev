/**
 * Admin users export (#1136).
 *
 *   GET /api/admin/users/export.csv?q=&role=   every user matching the console's search and role
 *                                               filter, with everything we hold about them except
 *                                               secrets (password and token hashes)
 */

import { Router } from 'express';
import { z } from 'zod';
import { adminAuth } from '../../legacy/middleware/adminAuth.js';
import User from '../../legacy/models/User.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { validate } from '../../core/validation/index.js';
import type { ServerModule } from '../types.js';
import { csvRow } from './csv.js';

type UserRow = Record<string, unknown> & { _id: { toString(): string } };

const yes = (value: unknown) => (value === true ? 'yes' : 'no');

/** Column, and how to read it. Hashes and tokens are never exported. */
const COLUMNS: Array<[string, (u: UserRow, parents: Map<string, string>) => unknown]> = [
  ['ID', (u) => u._id.toString()],
  ['Name', (u) => u.name],
  ['Username', (u) => u.displayName],
  ['Email', (u) => u.email],
  ['Role', (u) => u.role],
  ['Owner', (u) => yes(u.isOwner)],
  ['Email verified', (u) => yes(u.emailVerified)],
  ['Email verified at', (u) => u.emailVerifiedAt],
  ['Friend code', (u) => u.friendCode],
  ['Friend requests', (u) => (u.friendRequestsEnabled === false ? 'off' : 'on')],
  ['Organisation', (u) => u.organisationName],
  ['Parent email', (u, parents) => (u.familyOwnerId ? (parents.get(String(u.familyOwnerId)) ?? String(u.familyOwnerId)) : '')],
  ['Plan', (u) => u.subscriptionPlan],
  ['Plan subject', (u) => u.subscriptionSubject],
  ['Plan active', (u) => yes(u.hasActiveSubscription)],
  ['Plan expires', (u) => u.subscriptionExpiresAt],
  ['Stripe customer', (u) => u.stripeCustomerId],
  ['Trial status', (u) => u.trialStatus],
  ['Trial plan', (u) => u.trialPlan],
  ['Trial days', (u) => u.trialDays],
  ['Trial started', (u) => u.trialStartedAt],
  ['Trial ends', (u) => u.trialEndsAt],
  ['Trial source', (u) => u.trialSource],
  ['Free trial used', (u) => yes(u.freeTrialClaimed)],
  ['Rewards', (u) => (Array.isArray(u.rewardGrants) ? u.rewardGrants.length : 0)],
  ['Test account', (u) => yes(u.isTestAccount)],
  ['Created', (u) => u.createdAt],
  ['Updated', (u) => u.updatedAt],
];

const query = z.object({
  q: z.string().trim().max(200).optional().default(''),
  role: z.enum(['all', 'student', 'teacher', 'parent', 'school_admin', 'admin']).optional().default('all'),
});

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

export const adminUsersModule: ServerModule = {
  key: 'admin-users',
  mount(app) {
    const router = Router();
    router.use(adminAuth as unknown as RequestHandler);

    router.get(
      '/export.csv',
      validate({ query }),
      handle(async (req, res) => {
        const { q, role } = req.query as unknown as z.infer<typeof query>;
        const users = (await User.find(role !== 'all' ? { role } : {})
          .select('-password_hash -emailVerifyTokenHash -passwordResetTokenHash')
          .sort({ createdAt: -1 })
          .lean()) as unknown as UserRow[];
        // The same search the console runs: name, email or id.
        const needle = q.toLowerCase();
        const shown = needle
          ? users.filter((u) => `${u._id.toString()} ${String(u.name ?? '')} ${String(u.email ?? '')}`.toLowerCase().includes(needle))
          : users;
        const parentIds = [...new Set(shown.map((u) => u.familyOwnerId).filter(Boolean).map(String))];
        const parentRows = (await User.find({ _id: { $in: parentIds } }).select('email').lean()) as unknown as UserRow[];
        const parents = new Map(parentRows.map((p) => [p._id.toString(), String(p.email ?? '')]));
        const lines = [
          csvRow(COLUMNS.map(([name]) => name)),
          ...shown.map((u) => csvRow(COLUMNS.map(([, read]) => read(u, parents)))),
        ];
        const day = new Date().toISOString().slice(0, 10);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="users-${day}.csv"`);
        res.setHeader('Cache-Control', 'no-store');
        // A byte-order mark so Excel reads names with accents correctly.
        res.send(`﻿${lines.join('\r\n')}\r\n`);
      }),
    );

    app.use('/api/admin/users', router);
  },
};
