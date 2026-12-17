/**
 * `GET /api/curriculum/*` — the client picker's curriculum source, proxied from the engine's
 * `/curriculum/*` read API over the mirror (ADR-0002, #42) with a short cache in front.
 *
 * The picker (`client/src/core/curriculum/api.ts`) speaks `{ id, name }` options, so key stages
 * and year groups are re-keyed from the engine's `code`; topics carry `unitId` and their
 * objectives as `skills`. `/topics/:id` and `/search` pass the engine's richer shapes through.
 *
 * Cached for `CURRICULUM_CACHE_TTL_S` (5 min) per path + query: the mirror only changes when a
 * sync runs, and the picker fans out into several small requests per screen. Curriculum metadata
 * is not sensitive, so no sign-in is required; a signed-in learner's context is still forwarded.
 */

import { Router } from 'express';
import { requireEngine } from '../../core/engineGateway/index.js';
import { engineUserFor } from '../../core/engineGateway/requestUser.js';
import { AppError } from '../../core/errors/index.js';
import type { NextFunction, Request, Response } from '../../core/http.js';
import type { ServerModule } from '../types.js';

type Option<Id extends string | number> = { id: Id; name: string };

type EngineYear = { code: string; name: string; keyStage: string; sortOrder: number };
type EngineKeyStage = { code: string; name: string; sortOrder: number; yearGroups: EngineYear[] };
type EngineSubject = { id: number; name: string; slug: string | null };
type EngineUnit = { id: number; subjectId: number; name: string; sortOrder: number; topicCount: number };
type EngineTopic = { id: number; unitId: number; name: string; objectives: string[]; sortOrder: number };

const ALLOWED_QUERY = ['keyStage', 'yearGroup', 'subjectId', 'unitId', 'q', 'limit'] as const;

function pickQuery(req: Request): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of ALLOWED_QUERY) {
    const value = req.query[key];
    if (typeof value === 'string' && value !== '') out[key] = value;
  }
  return out;
}

function requireParam(query: Record<string, string>, name: string): string {
  const value = query[name];
  if (!value) throw AppError.badRequest('VALIDATION_ERROR', `Missing query parameter: ${name}`, { param: name });
  return value;
}

export const curriculumModule: ServerModule = {
  key: 'curriculum',
  mount(app, ctx) {
    const router = Router();
    const ttl = ctx.config.cache.curriculumTtlS;

    /** Fetches `enginePath` (cached), maps it, and answers; errors flow to the error handler. */
    const proxy = <TEngine, TOut>(
      enginePath: (query: Record<string, string>, req: Request) => string,
      map: (body: TEngine) => TOut,
      required: string[] = [],
    ) => (req: Request, res: Response, next: NextFunction) => {
      (async () => {
        const query = pickQuery(req);
        for (const name of required) requireParam(query, name);
        const path = enginePath(query, req);
        const cacheKey = `curriculum:${path}?${new URLSearchParams(query).toString()}`;
        const cached = await ctx.cache.get<TOut>(cacheKey);
        if (cached !== undefined) {
          res.setHeader('X-Cache', 'HIT');
          res.json(cached);
          return;
        }
        const engine = requireEngine(ctx.engine);
        const body = await engine.get<TEngine>(path, { query, user: await engineUserFor(req) });
        const mapped = map(body);
        await ctx.cache.set(cacheKey, mapped, ttl);
        res.setHeader('X-Cache', 'MISS');
        res.json(mapped);
      })().catch(next);
    };

    const keyStages = proxy<EngineKeyStage[], Option<string>[]>(
      () => '/curriculum/keystages',
      (stages) => stages.map((s) => ({ id: s.code, name: s.name })),
    );
    router.get('/curriculum/key-stages', keyStages);
    router.get('/curriculum/keystages', keyStages);

    router.get(
      '/curriculum/years',
      proxy<EngineYear[], Option<string>[]>(
        () => '/curriculum/years',
        (years) => years.map((y) => ({ id: y.code, name: y.name })),
        ['keyStage'],
      ),
    );

    router.get(
      '/curriculum/subjects',
      proxy<EngineSubject[], Option<number>[]>(
        () => '/curriculum/subjects',
        (subjects) => subjects.map((s) => ({ id: s.id, name: s.name })),
      ),
    );

    router.get(
      '/curriculum/units',
      proxy<EngineUnit[], Array<Option<number> & { subjectId: number; topicCount: number }>>(
        () => '/curriculum/units',
        (units) => units.map((u) => ({ id: u.id, name: u.name, subjectId: u.subjectId, topicCount: u.topicCount })),
        ['subjectId'],
      ),
    );

    router.get(
      '/curriculum/topics',
      proxy<EngineTopic[], Array<Option<number> & { unitId: number; skills: string[] }>>(
        () => '/curriculum/topics',
        (topics) => topics.map((t) => ({ id: t.id, name: t.name, unitId: t.unitId, skills: t.objectives })),
        ['unitId'],
      ),
    );

    router.get(
      '/curriculum/topics/:id',
      proxy<Record<string, unknown>, Record<string, unknown>>(
        (_query, req) => {
          const id = Number(req.params.id);
          if (!Number.isInteger(id) || id <= 0) throw AppError.badRequest('VALIDATION_ERROR', 'Topic id must be a positive integer');
          return `/curriculum/topics/${id}`;
        },
        (topic) => topic,
      ),
    );

    router.get(
      '/curriculum/search',
      proxy<Record<string, unknown>, Record<string, unknown>>(
        () => '/curriculum/search',
        (result) => result,
        ['q'],
      ),
    );

    app.use('/api', router);
  },
};
