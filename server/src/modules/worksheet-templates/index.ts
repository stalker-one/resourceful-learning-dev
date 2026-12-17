/**
 * `/api/worksheet-templates` — the worksheet template builder (#200, docs/tools/worksheet-builder.md).
 *
 *   GET    /api/worksheet-templates              the templates the caller may see
 *   POST   /api/worksheet-templates              create one (import: the same body, with overrides)
 *   GET    /api/worksheet-templates/resolve      which template applies to a curriculum position
 *   GET    /api/worksheet-templates/:id          one template, for the editor
 *   PATCH  /api/worksheet-templates/:id          save a change (bumps `version`)
 *   POST   /api/worksheet-templates/:id/duplicate  copy it, into this school
 *   POST   /api/worksheet-templates/:id/reset    back to the key stage's defaults
 *   DELETE /api/worksheet-templates/:id          remove
 *   POST   /api/worksheet-templates/preview      the sample sheet rendered with a draft template
 *
 * A platform admin sees and edits everything, including the platform default (`schoolId: null`).
 * A school admin or teacher sees their school's templates and the platform default, and may only
 * write templates belonging to their own school.
 */

import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { requireEngine, type EngineUserContext } from '../../core/engineGateway/index.js';
import { engineUserFor } from '../../core/engineGateway/requestUser.js';
import { AppError } from '../../core/errors/index.js';
import { isFeatureOn } from '../../core/features/index.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { validate } from '../../core/validation/index.js';
import { studentAuth } from '../../legacy/middleware/studentAuth.js';
import type { ModuleContext, ServerModule } from '../types.js';
import {
  canEdit,
  canSee,
  FEATURE,
  resolveTemplate,
  toClient,
  WorksheetTemplate,
  type WorksheetTemplateDoc,
} from '../../core/worksheetTemplates/index.js';

const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'expected a colour like #2f6bb3');

/**
 * One block as a school placed it (#224, #242).
 *
 * The school owns the frame — order, width, heading, where the content comes from, how many
 * columns, whether pictures may appear, which accent it prints in. It does not own the questions:
 * their text, difficulty and marks stay with the generator and the curriculum, so there is
 * deliberately nothing here to set them with.
 */
const blockSchema = z
  .object({
    /** This placing's own id. The same block may be placed more than once (#263), so the id —
     *  not the kind — is what a picture is pinned to and what the engine plans from. */
    id: z.string().trim().max(64).optional(),
    kind: z.string().trim().min(1).max(40),
    show: z.boolean().optional(),
    span: z.enum(['full', 'half']).optional(),
    title: z.string().trim().max(60).optional(),
    source: z.enum(['dynamic', 'static']).optional(),
    content: z.string().max(2000).optional(),
    subjectId: z.coerce.number().int().positive().nullable().optional(),
    topicId: z.coerce.number().int().positive().nullable().optional(),
    columns: z.coerce.number().int().min(1).max(3).optional(),
    images: z.boolean().optional(),
    colour: z.enum(['primary', 'accent', 'success', 'warning', 'muted']).optional(),
  })
  .strict();

/** A picture a teacher uploaded against the template (#245). */
const imageSchema = z
  .object({
    url: z.string().trim().min(1).max(1024),
    alt: z.string().trim().max(120).optional(),
    role: z.enum(['decoration', 'mascot', 'counter']).optional(),
    align: z.enum(['auto', 'left', 'right', 'centre']).optional(),
    /** The placed block this picture belongs to (#263). */
    blockId: z.string().trim().max(64).nullable().optional(),
    /** How it was pinned before blocks could repeat: to the first block of a kind. */
    blockKind: z.string().trim().max(40).nullable().optional(),
  })
  .strict();

const overridesSchema = z
  .object({
    /** The order the blocks come down the page, and what each one looks like. */
    blocks: z.array(blockSchema).max(40).optional(),
    /** The teacher's own pictures, spread across the sheet by the engine. */
    images: z.array(imageSchema).max(24).optional(),
    brand: z
      .object({
        name: z.string().trim().max(80).optional(),
        tagline: z.string().trim().max(120).optional(),
        logoUrl: z.string().trim().max(1024).optional(),
        primary: colour.optional(),
        ink: colour.optional(),
        accentSoft: colour.optional(),
      })
      .partial()
      .optional(),
    type: z
      .object({
        bodyPt: z.number().min(6).max(36).optional(),
        headingPt: z.number().min(10).max(60).optional(),
        sectionPt: z.number().min(8).max(40).optional(),
        smallPt: z.number().min(5).max(24).optional(),
        lineHeight: z.number().min(1).max(2.5).optional(),
      })
      .partial()
      .optional(),
    spacing: z
      .object({
        sectionGapMm: z.number().min(0).max(30).optional(),
        questionGapMm: z.number().min(0).max(30).optional(),
        pageMarginMm: z.number().min(6).max(30).optional(),
      })
      .partial()
      .optional(),
    sections: z
      .object({
        style: z.enum(['numbered-panels', 'lettered', 'lettered-exam']).optional(),
        columns: z.number().int().min(1).max(2).optional(),
        panelTints: z.array(colour).max(6).optional(),
        numbering: z.enum(['per-panel', 'continuous']).optional(),
      })
      .partial()
      .optional(),
    answers: z
      .object({
        space: z.enum(['box-large', 'box-generous', 'lines-medium', 'by-marks']).optional(),
        boxMm: z.number().min(4).max(40).optional(),
        linesPerMark: z.number().min(0.5).max(4).optional(),
      })
      .partial()
      .optional(),
    instructions: z
      .object({
        words: z.number().int().min(3).max(60).optional(),
        tone: z.string().trim().max(160).optional(),
      })
      .partial()
      .optional(),
    show: z
      .object({
        marks: z.boolean().optional(),
        selfCheck: z.boolean().optional(),
        mascot: z.boolean().optional(),
        objective: z.boolean().optional(),
        metaStrip: z.boolean().optional(),
        keySkills: z.boolean().optional(),
        nextSteps: z.boolean().optional(),
        wellDone: z.boolean().optional(),
      })
      .partial()
      .optional(),
    challengeLabel: z.string().trim().max(40).optional(),
    footerTagline: z.string().trim().max(120).optional(),
  })
  .strict();

const createSchema = z.object({
  name: z.string().trim().min(1).max(80),
  keyStage: z.string().trim().min(2).max(8),
  yearGroup: z.string().trim().max(32).default(''),
  subjectId: z.coerce.number().int().positive().nullable().default(null),
  isDefault: z.boolean().default(false),
  /** A platform admin may write the platform default by sending `schoolId: null`. */
  schoolId: z.string().trim().max(64).nullable().optional(),
  overrides: overridesSchema.default({}),
});

const patchSchema = createSchema.partial().omit({ schoolId: true });

const listQuerySchema = z.object({
  keyStage: z.string().trim().max(8).optional(),
  schoolId: z.string().trim().max(64).optional(),
});

const resolveQuerySchema = z.object({
  keyStage: z.string().trim().min(2).max(8),
  yearGroup: z.string().trim().max(32).optional(),
  subjectId: z.coerce.number().int().positive().optional(),
});

const previewSchema = z.object({
  keyStage: z.string().trim().min(2).max(8).default('KS3'),
  theme: z.enum(['printer_friendly', 'colourful']).default('colourful'),
  answers: z.boolean().default(false),
  overrides: overridesSchema.default({}),
  name: z.string().trim().max(80).default('Preview'),
});

const idParams = z.object({ id: z.string().regex(/^[a-f0-9]{24}$/i, 'not a template id') });

const staff: RequestHandler[] = [
  studentAuth as unknown as RequestHandler,
  (req: Request, res: Response, next: NextFunction) => {
    engineUserFor(req)
      .then((user) => {
        if (!user) throw AppError.unauthorized();
        req.user = { role: user.role, plan: user.plan };
        res.locals.engineUser = user;
        next();
      })
      .catch(next);
  },
];

const userOf = (res: Response): EngineUserContext => res.locals.engineUser as EngineUserContext;

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

/** Only staff build templates; a learner never sees this surface. */
function requireStaff(res: Response): EngineUserContext {
  const user = userOf(res);
  const allowed = ['platform_admin', 'admin', 'school_admin', 'teacher'];
  if (!allowed.includes(user.role ?? '')) throw AppError.forbidden('Staff only');
  return user;
}

async function ownTemplate(req: Request, res: Response): Promise<WorksheetTemplateDoc> {
  const user = requireStaff(res);
  const { id } = req.params;
  if (!isValidObjectId(id)) throw AppError.notFound('Template not found');
  const doc = await WorksheetTemplate.findById(id);
  if (!doc || !canSee(user.role, user.schoolId, doc.schoolId ?? null)) {
    throw AppError.notFound('Template not found');
  }
  return doc;
}

function assertWritable(user: EngineUserContext, doc: WorksheetTemplateDoc): void {
  const isPlatform = user.role === 'platform_admin';
  if (doc.schoolId === null && !isPlatform) {
    throw AppError.forbidden('The platform default can only be changed by a platform admin');
  }
  if (doc.schoolId !== null && !isPlatform && doc.schoolId !== user.schoolId) {
    throw AppError.forbidden('That template belongs to another school');
  }
  if (!canEdit(user.role, doc.schoolId ?? null)) throw AppError.forbidden('Not allowed');
}

export const worksheetTemplatesModule: ServerModule = {
  key: 'worksheet-templates',
  feature: FEATURE,
  mount(app, ctx: ModuleContext) {
    const router = Router();

    const featureOn: RequestHandler = (req, res, next) => {
      if (!isFeatureOn(FEATURE, ctx.config.featuresEnabled)) {
        res.status(404).json({ code: 'NOT_FOUND', message: 'API route not found', requestId: req.requestId });
        return;
      }
      next();
    };

    router.get(
      '/worksheet-templates',
      ...staff,
      featureOn,
      validate({ query: listQuerySchema }),
      handle(async (req, res) => {
        const user = requireStaff(res);
        const query = req.query as unknown as z.infer<typeof listQuerySchema>;
        const isPlatform = user.role === 'platform_admin';
        const filter: Record<string, unknown> = {};
        if (query.keyStage) filter.keyStage = query.keyStage;
        if (isPlatform) {
          if (query.schoolId) filter.schoolId = query.schoolId;
        } else {
          filter.$or = [{ schoolId: user.schoolId ?? null }, { schoolId: null }];
        }
        const rows = await WorksheetTemplate.find(filter).sort({ keyStage: 1, name: 1 });
        res.json({ items: rows.map(toClient) });
      }),
    );

    // The palette the designer draws from: one catalogue, served by the engine, never copied
    // into the client where it would drift from what actually renders (#224).
    router.get(
      '/worksheet-templates/blocks',
      ...staff,
      featureOn,
      handle(async (_req, res) => {
        requireStaff(res);
        const engine = requireEngine(ctx.engine);
        const blocks = await engine.get<{ blocks: Array<Record<string, string>> }>(
          '/tools/worksheet-builder/blocks',
          { user: userOf(res) },
        );
        res.setHeader('Cache-Control', 'private, max-age=300');
        res.json(blocks);
      }),
    );

    router.get(
      '/worksheet-templates/resolve',
      ...staff,
      featureOn,
      validate({ query: resolveQuerySchema }),
      handle(async (req, res) => {
        const user = requireStaff(res);
        const query = req.query as unknown as z.infer<typeof resolveQuerySchema>;
        const doc = await resolveTemplate({
          schoolId: user.schoolId ?? null,
          keyStage: query.keyStage,
          yearGroup: query.yearGroup ?? '',
          subjectId: query.subjectId ?? null,
        });
        res.json({ template: doc ? toClient(doc) : null });
      }),
    );

    router.post(
      '/worksheet-templates/preview',
      ...staff,
      featureOn,
      validate({ body: previewSchema }),
      handle(async (req, res) => {
        requireStaff(res);
        const engine = requireEngine(ctx.engine);
        const body = req.body as z.infer<typeof previewSchema>;
        const preview = await engine.post<{ html: string; keyStage: string; pages: number | null }>(
          '/tools/worksheet-builder/preview',
          {
            body: {
              keyStage: body.keyStage,
              theme: body.theme,
              answers: body.answers,
              template: { name: body.name, ...body.overrides },
            },
            user: userOf(res),
          },
        );
        res.json(preview);
      }),
    );

    router.post(
      '/worksheet-templates',
      ...staff,
      featureOn,
      validate({ body: createSchema }),
      handle(async (req, res) => {
        const user = requireStaff(res);
        const body = req.body as z.infer<typeof createSchema>;
        const isPlatform = user.role === 'platform_admin';
        // Only a platform admin can put a template outside their own school.
        const schoolId = isPlatform ? (body.schoolId ?? user.schoolId ?? null) : (user.schoolId ?? null);
        if (!canEdit(user.role, schoolId)) throw AppError.forbidden('Not allowed');

        const doc = await WorksheetTemplate.create({
          schoolId,
          name: body.name,
          keyStage: body.keyStage,
          yearGroup: body.yearGroup,
          subjectId: body.subjectId,
          isDefault: body.isDefault,
          overrides: body.overrides,
          createdBy: user.userId,
          updatedBy: user.userId,
        });
        res.status(201).json(toClient(doc));
      }),
    );

    router.get(
      '/worksheet-templates/:id',
      ...staff,
      featureOn,
      validate({ params: idParams }),
      handle(async (req, res) => {
        res.json(toClient(await ownTemplate(req, res)));
      }),
    );

    router.patch(
      '/worksheet-templates/:id',
      ...staff,
      featureOn,
      validate({ params: idParams, body: patchSchema }),
      handle(async (req, res) => {
        const doc = await ownTemplate(req, res);
        assertWritable(userOf(res), doc);
        const body = req.body as z.infer<typeof patchSchema>;

        if (body.name !== undefined) doc.name = body.name;
        if (body.keyStage !== undefined) doc.keyStage = body.keyStage;
        if (body.yearGroup !== undefined) doc.yearGroup = body.yearGroup;
        if (body.subjectId !== undefined) doc.subjectId = body.subjectId;
        if (body.isDefault !== undefined) doc.isDefault = body.isDefault;
        if (body.overrides !== undefined) {
          doc.set('overrides', body.overrides);
          doc.markModified('overrides');
        }
        // A new version means a cached PDF from the old one is never served again.
        doc.version += 1;
        doc.updatedBy = userOf(res).userId;
        await doc.save();
        res.json(toClient(doc));
      }),
    );

    router.post(
      '/worksheet-templates/:id/duplicate',
      ...staff,
      featureOn,
      validate({ params: idParams }),
      handle(async (req, res) => {
        const user = requireStaff(res);
        const source = await ownTemplate(req, res);
        const copy = await WorksheetTemplate.create({
          schoolId: user.schoolId ?? null,
          name: `${source.name} (copy)`,
          keyStage: source.keyStage,
          yearGroup: source.yearGroup,
          subjectId: source.subjectId,
          isDefault: false,
          overrides: source.get('overrides'),
          createdBy: user.userId,
          updatedBy: user.userId,
        });
        res.status(201).json(toClient(copy));
      }),
    );

    router.post(
      '/worksheet-templates/:id/reset',
      ...staff,
      featureOn,
      validate({ params: idParams }),
      handle(async (req, res) => {
        const doc = await ownTemplate(req, res);
        assertWritable(userOf(res), doc);
        // Back to the key stage's own tokens: no overrides at all.
        doc.set('overrides', {});
        doc.markModified('overrides');
        doc.version += 1;
        doc.updatedBy = userOf(res).userId;
        await doc.save();
        res.json(toClient(doc));
      }),
    );

    router.delete(
      '/worksheet-templates/:id',
      ...staff,
      featureOn,
      validate({ params: idParams }),
      handle(async (req, res) => {
        const doc = await ownTemplate(req, res);
        assertWritable(userOf(res), doc);
        await doc.deleteOne();
        res.status(204).end();
      }),
    );

    app.use('/api', router);
  },
};

export default worksheetTemplatesModule;
