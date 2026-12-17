/**
 * My Teaching Profile (#1234, design slide 15): the defaults every later step prefills from —
 * the curriculum, lesson length, paper size and the template a new lesson starts in.
 *
 *   GET /api/lesson-studio/profile   the profile, with defaults when it was never saved
 *   PUT /api/lesson-studio/profile   save it
 *
 * Curriculum (decided 2026-12-09): UK curricula come from the Resource Hub mirror (`kind: 'hub'`);
 * any other curriculum is named by the teacher (`kind: 'other'`) and the AI aligns to it, marking
 * whatever standards it suggests for the teacher to check.
 */

import mongoose, { type InferSchemaType } from 'mongoose';
import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../core/validation/index.js';
import { handle, ownerOf } from './access.js';

export const CURRICULUM_KINDS = ['hub', 'other'] as const;
export const PAPER_SIZES = ['A4', 'Letter'] as const;
export const PLANNING_LAYOUTS = ['standard', 'detailed', 'quick'] as const;

/** The hub mirror is the National Curriculum for England; that is what `kind: 'hub'` means. */
export const HUB_CURRICULUM = 'National Curriculum (England)';

const ProfileSchema = new mongoose.Schema(
  {
    ownerId: { type: String, required: true, unique: true },
    schoolName: { type: String, default: '', trim: true, maxlength: 80 },
    country: { type: String, default: 'United Kingdom', trim: true, maxlength: 60 },
    curriculumKind: { type: String, enum: CURRICULUM_KINDS, default: 'hub' },
    curriculumName: { type: String, default: HUB_CURRICULUM, trim: true, maxlength: 80 },
    timezone: { type: String, default: 'Europe/London', trim: true, maxlength: 64 },
    paperSize: { type: String, enum: PAPER_SIZES, default: 'A4' },
    defaultDuration: { type: Number, default: 60, min: 20, max: 180 },
    planningLayout: { type: String, enum: PLANNING_LAYOUTS, default: 'standard' },
    defaultTemplateId: { type: String, default: '' },
    /** The teacher's own PowerPoint template for slides (#1319); empty: LessonStudio slides. */
    defaultSlidesTemplateId: { type: String, default: '' },
    saved: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'lesson_studio_profiles' },
);

export type ProfileDoc = InferSchemaType<typeof ProfileSchema>;

export const StudioProfile = mongoose.model('LessonStudioProfile', ProfileSchema);

export const profileBodySchema = z
  .object({
    schoolName: z.string().trim().max(80).default(''),
    country: z.string().trim().min(2).max(60),
    curriculumKind: z.enum(CURRICULUM_KINDS),
    curriculumName: z.string().trim().max(80).default(''),
    timezone: z.string().trim().min(3).max(64),
    paperSize: z.enum(PAPER_SIZES),
    defaultDuration: z.coerce.number().int().min(20).max(180),
    planningLayout: z.enum(PLANNING_LAYOUTS),
    defaultTemplateId: z.string().trim().max(64).default(''),
  })
  .superRefine((value, ctx) => {
    if (value.curriculumKind === 'other' && value.curriculumName.length < 2) {
      ctx.addIssue({ code: 'custom', path: ['curriculumName'], message: 'Name the curriculum you teach' });
    }
  });

export type ProfileBody = z.infer<typeof profileBodySchema>;

export type ProfileView = Omit<ProfileDoc, 'ownerId' | 'createdAt' | 'updatedAt' | 'defaultSlidesTemplateId'>;

const DEFAULTS: ProfileView = {
  schoolName: '',
  country: 'United Kingdom',
  curriculumKind: 'hub',
  curriculumName: HUB_CURRICULUM,
  timezone: 'Europe/London',
  paperSize: 'A4',
  defaultDuration: 60,
  planningLayout: 'standard',
  defaultTemplateId: '',
  saved: false,
};

export function toProfileView(doc: Partial<ProfileDoc> | null | undefined): ProfileView {
  if (!doc) return { ...DEFAULTS };
  return {
    schoolName: doc.schoolName ?? DEFAULTS.schoolName,
    country: doc.country ?? DEFAULTS.country,
    curriculumKind: doc.curriculumKind ?? DEFAULTS.curriculumKind,
    curriculumName: doc.curriculumName || DEFAULTS.curriculumName,
    timezone: doc.timezone ?? DEFAULTS.timezone,
    paperSize: doc.paperSize ?? DEFAULTS.paperSize,
    defaultDuration: doc.defaultDuration ?? DEFAULTS.defaultDuration,
    planningLayout: doc.planningLayout ?? DEFAULTS.planningLayout,
    defaultTemplateId: doc.defaultTemplateId ?? DEFAULTS.defaultTemplateId,
    saved: doc.saved ?? false,
  };
}

/** The saved profile, or the defaults: every caller gets a complete profile to prefill from. */
export async function loadProfile(ownerId: string): Promise<ProfileView> {
  return toProfileView(await StudioProfile.findOne({ ownerId }).lean());
}

export function profileRoutes(router: Router): void {
  router.get(
    '/profile',
    handle(async (_req, res) => {
      res.json(await loadProfile(ownerOf(res)));
    }),
  );

  router.put(
    '/profile',
    validate({ body: profileBodySchema }),
    handle(async (req, res) => {
      const body = req.body as ProfileBody;
      const curriculumName = body.curriculumKind === 'hub' ? HUB_CURRICULUM : body.curriculumName;
      const doc = await StudioProfile.findOneAndUpdate(
        { ownerId: ownerOf(res) },
        { $set: { ...body, curriculumName, saved: true } },
        { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true },
      ).lean();
      res.json(toProfileView(doc));
    }),
  );
}
