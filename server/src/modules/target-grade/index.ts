/**
 * `/api/target-grade` — Grade Target calculator (spec: `docs/tools/target-grade-calculator.md`, #1205).
 *
 *   GET  /api/target-grade/options                                    boards, qualifications, June series
 *   GET  /api/target-grade/specs?board=&qualification=&year=&q=       courses by code or name
 *   GET  /api/target-grade/specs/:board/:qualification/:year/:code    a course: tiers, options, papers
 *   POST /api/target-grade/calculate                                  marks needed for each grade
 *
 * The boundaries are the boards' own published June tables (AQA, OCR, Pearson Edexcel), imported
 * by `scripts/grade-boundaries` into `server/data/grade-boundaries/`. Nothing is stored per learner.
 */

import { Router } from 'express';
import { engineUserFor } from '../../core/engineGateway/requestUser.js';
import { AppError } from '../../core/errors/index.js';
import { requireFeature } from '../../core/features/middleware.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { validate } from '../../core/validation/index.js';
import { studentAuth } from '../../legacy/middleware/studentAuth.js';
import type { ServerModule } from '../types.js';
import { catalogue, findSpec, history, latestYear, resolve, SCALES, searchSpecs, type Board, type Qualification } from './boundaries.js';
import { calculate } from './calculate.js';
import { calculateBodySchema, searchQuerySchema, specParamsSchema, type CalculateBody } from './schemas.js';

export const FEATURE = 'grade-calculator';

/** Signed in, on any plan or none: the calculator is free for every account (#1223). */
const signedIn: RequestHandler[] = [
  studentAuth as unknown as RequestHandler,
  (req: Request, res: Response, next: NextFunction) => {
    engineUserFor(req)
      .then((user) => {
        if (!user) throw AppError.unauthorized();
        req.user = { role: user.role, plan: user.plan };
        next();
      })
      .catch(next);
  },
  requireFeature(FEATURE),
];

export const targetGradeModule: ServerModule = {
  key: 'target-grade',
  feature: FEATURE,
  mount(app) {
    const router = Router();
    router.use(...signedIn);

    router.get('/options', (_req, res) => {
      res.json({ boards: catalogue() });
    });

    router.get('/specs', validate({ query: searchQuerySchema }), (req, res) => {
      const board = req.query.board as Board;
      const qualification = req.query.qualification as Qualification;
      const year = req.query.year ? Number(req.query.year) : latestYear(board, qualification);
      res.json({ year, specs: year ? searchSpecs(board, qualification, year, String(req.query.q ?? '')) : [] });
    });

    router.get('/specs/:board/:qualification/:year/:code', validate({ params: specParamsSchema }), (req, res) => {
      const { board, qualification, year, code } = req.params as unknown as {
        board: Board;
        qualification: Qualification;
        year: number;
        code: string;
      };
      const { file, spec } = findSpec(board, qualification, Number(year), code);
      res.json({
        board,
        qualification,
        year: file.year,
        series: file.series,
        sources: file.sources,
        spec: { ...spec, grades: SCALES[spec.scale] },
      });
    });

    router.post('/calculate', validate({ body: calculateBodySchema }), (req, res) => {
      const body = req.body as CalculateBody;
      const { spec } = findSpec(body.board, body.qualification, body.year, body.code);
      const selection = { tier: body.tier, option: body.option, papers: body.papers };
      const resolved = resolve(spec, selection);
      for (const [paper, mark] of Object.entries(body.marks)) {
        const found = resolved.papers.find((p) => p.code === paper);
        if (!found) throw AppError.badRequest('PAPERS_NOT_VALID', `${paper} is not one of the papers chosen.`);
        if (mark > found.max) throw AppError.badRequest('MARK_TOO_HIGH', `${found.name} is out of ${found.max}.`);
      }
      res.json({
        selection: {
          tier: resolved.tier.tier,
          option: resolved.option,
          papers: resolved.papers,
          boundaries: resolved.boundaries,
        },
        ...calculate(resolved, SCALES[spec.scale], body.marks),
        history: history(body.board, body.qualification, spec.code, selection),
      });
    });

    app.use('/api/target-grade', router);
  },
};
