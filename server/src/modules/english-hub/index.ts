/**
 * `/api/english-hub` — GCSE English Learning Hub (spec: docs/tools/english-hub.md).
 *
 * Articles, sidebar sections (page banners), and timeline blocks. Images →
 * `server/uploads/english-hub` via the shared local uploader.
 */

import { Router } from 'express';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import type { Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../core/errors/index.js';
import { requireFeature } from '../../core/features/middleware.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { validate } from '../../core/validation/index.js';
import { getJwtSecret } from '../../legacy/config/env.js';
import { adminAuth } from '../../legacy/middleware/adminAuth.js';
import { deleteLocalUpload, saveLocalUpload } from '../../legacy/utils/localUpload.js';
import { borrowedPicture, pictureLibrary } from './sections/pictures.js';
import type { ServerModule } from '../types.js';
import { ENGLISH_HUB_CATEGORIES, ENGLISH_HUB_CATEGORY_IDS } from './categories.js';
import { DEFAULT_SECTION_SEEDS, REPLACED_SECTION_KEY } from './navDefaults.js';
import { EnglishHubFullText, EnglishHubReadProgress, EnglishHubScene } from './fullText/model.js';
import { mountFullText } from './fullText/routes.js';
import { EnglishHubQuiz, EnglishHubQuizAttempt, EnglishHubQuizGeneration } from './quizzes/model.js';
import { mountQuizzes } from './quizzes/routes.js';
import { mountMusicVideo } from './musicVideo.js';
import { EnglishHubSectionContent } from './sections/model.js';
import { mountSections, publishedSection } from './sections/routes.js';
import { progressByArticle } from './progress.js';
import {
  EnglishHubArticle,
  EnglishHubBlock,
  EnglishHubSection,
  MARKER_TONES,
  TEXT_KINDS,
  toArticleClient,
  toBlockClient,
  toNavItem,
  toOverviewGlanceClient,
  toMusicVideoClient,
  toOverviewVideoClient,
  toSectionClient,
  type EnglishHubArticleDoc,
  type EnglishHubBlockDoc,
  type EnglishHubSectionDoc,
  MAX_TOP_QUOTES,
} from './model.js';

export const FEATURE = 'english-hub';
const UPLOAD_FOLDER = 'english-hub';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: parseInt(process.env.UPLOAD_MAX_BYTES || '10485760', 10) },
});

const categoryEnum = z.enum(ENGLISH_HUB_CATEGORY_IDS as [string, ...string[]]);
const navGroupEnum = z.enum(['overview', 'the-text', 'explore', 'exam']);
const toneEnum = z.enum(MARKER_TONES);

/**
 * An image the browser has already uploaded, named back to us.
 *
 * A cover used to arrive as a multipart file, so its url and path were ours by construction. The
 * browser now uploads first and sends the pair back (#604), which means the server has to say
 * what it will accept instead of storing whatever it is handed: our own uploads route, and this
 * feature's corner of it. `deleteLocalUpload` already refuses to escape the uploads root — this
 * is what keeps one feature from clearing another's files on the next edit.
 */
const uploadedUrl = z
  .string()
  .trim()
  .max(300)
  .regex(new RegExp(`^/api/uploads/${UPLOAD_FOLDER}/[\\w.-]+$`), 'must be an english-hub upload');
const uploadedPath = z
  .string()
  .trim()
  .max(200)
  .regex(new RegExp(`^${UPLOAD_FOLDER}/[\\w.-]+$`), 'must be an english-hub upload');
/** A picture the site already ships in `public/images`. */
const sitePicture = z
  .string()
  .trim()
  .max(200)
  .regex(/^\/images\/[\w./-]+$/, 'must be an english-hub upload or a site picture')
  .refine((value) => !value.includes('..'), 'must be an english-hub upload or a site picture');

function asBool(value: unknown, fallback: boolean): boolean {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  const s = String(value).toLowerCase();
  if (s === 'true' || s === '1') return true;
  if (s === 'false' || s === '0') return false;
  return fallback;
}

const createArticleSchema = z.object({
  title: z.string().trim().min(1).max(120),
  author: z.string().trim().min(1).max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'slug must be kebab-case')
    .max(140)
    .optional(),
  category: categoryEnum,
  kind: z.enum(TEXT_KINDS).optional(),
  summary: z.string().trim().max(500).optional().default(''),
  quoteText: z.string().trim().max(280).optional().default(''),
  quoteAttribution: z.string().trim().max(120).optional().default(''),
  sectionCount: z.coerce.number().int().min(0).max(200).optional().default(0),
  fullTextIncluded: z.unknown().optional(),
  sortOrder: z.coerce.number().int().optional().default(0),
  published: z.unknown().optional(),
  imageUrl: uploadedUrl.optional(),
  imagePath: uploadedPath.optional(),
  quoteImageUrl: uploadedUrl.optional(),
  quoteImagePath: uploadedPath.optional(),
  overviewGlance: z
    .object({
      heading: z.string().trim().max(120).optional(),
      intro: z.string().trim().max(1000).optional(),
      about: z.string().trim().max(2000).optional(),
      genre: z.string().trim().max(80).optional(),
      year: z.string().trim().max(40).optional(),
      characters: z.string().trim().max(300).optional(),
      signatureQuote: z.string().trim().max(280).optional(),
      themes: z.array(z.string().trim().max(60)).max(20).optional(),
      examWhy: z.string().trim().max(2000).optional(),
      revisionTip: z.string().trim().max(800).optional(),
      plotBannerImageUrl: uploadedUrl.or(z.literal('')).optional(),
      plotBannerImagePath: uploadedPath.or(z.literal('')).optional(),
      charactersBannerImageUrl: uploadedUrl.or(z.literal('')).optional(),
      charactersBannerImagePath: uploadedPath.or(z.literal('')).optional(),
      themesBannerImageUrl: uploadedUrl.or(z.literal('')).optional(),
      themesBannerImagePath: uploadedPath.or(z.literal('')).optional(),
      plotBandTitle: z.string().trim().max(120).optional(),
      plotBandDescription: z.string().trim().max(600).optional(),
      charactersBandTitle: z.string().trim().max(120).optional(),
      charactersBandDescription: z.string().trim().max(600).optional(),
      themesBandTitle: z.string().trim().max(120).optional(),
      themesBandDescription: z.string().trim().max(600).optional(),
      contextHeading: z.string().trim().max(120).optional(),
      contextBody: z.string().trim().max(8000).optional(),
      contextImageUrl: uploadedUrl.or(z.literal('')).optional(),
      contextImagePath: uploadedPath.or(z.literal('')).optional(),
      faqs: z
        .array(
          z.object({
            q: z.string().trim().max(200),
            a: z.string().trim().max(1200).optional().default(''),
          }),
        )
        .max(12)
        .optional(),
      // The Overview's top quotes and their pictures (#1132). A picture is an upload, or one the
      // site already ships (the built-in quotes use `/images/...`), or none.
      topQuotes: z
        .array(
          z.object({
            theme: z.string().trim().max(80).default(''),
            text: z.string().trim().min(1, 'A quote needs its words').max(400),
            who: z.string().trim().max(80).default(''),
            act: z.string().trim().max(30).default(''),
            scene: z.string().trim().max(30).default(''),
            meaning: z.string().trim().max(800).default(''),
            analysis: z.string().trim().max(1200).default(''),
            why: z.string().trim().max(800).default(''),
            imageUrl: uploadedUrl.or(sitePicture).or(z.literal('')).default(''),
            imagePath: uploadedPath.or(z.literal('')).default(''),
          }),
        )
        .max(MAX_TOP_QUOTES)
        .optional(),
    })
    .optional(),
  musicVideo: z
    .object({
      title: z.string().trim().max(120).optional(),
      intro: z.string().trim().max(600).optional(),
      source: z.enum(['link', 'file']).optional(),
      linkUrl: z
        .string()
        .trim()
        .max(300)
        .refine((v) => v === '' || /^https:\/\/\S+$/i.test(v), 'must be an https link')
        .optional(),
    })
    .optional(),
  overviewVideo: z
    .object({
      enabled: z.boolean().optional(),
      title: z.string().trim().max(120).optional(),
      description: z.string().trim().max(600).optional(),
      youtubeUrl: z.string().trim().max(300).optional(),
      highlights: z
        .array(
          z.object({
            title: z.string().trim().max(80),
            description: z.string().trim().max(200).optional().default(''),
            icon: z.enum(['play', 'book', 'bulb']).optional().default('play'),
          }),
        )
        .max(6)
        .optional(),
    })
    .optional(),
});

const patchArticleSchema = createArticleSchema.partial();

const sectionBodySchema = z.object({
  key: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(64)
    .optional(),
  navGroup: navGroupEnum.optional(),
  navLabel: z.string().trim().min(1).max(80).optional(),
  icon: z.string().trim().max(32).optional(),
  pageEyebrow: z.string().trim().max(64).optional(),
  pageTitle: z.string().trim().min(1).max(120).optional(),
  pageDescription: z.string().trim().max(600).optional(),
  sortOrder: z.coerce.number().int().optional(),
  published: z.unknown().optional(),
  bannerImageUrl: uploadedUrl.optional(),
  bannerImagePath: uploadedPath.optional(),
});

const createSectionSchema = sectionBodySchema.extend({
  key: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(64),
  navGroup: navGroupEnum,
  navLabel: z.string().trim().min(1).max(80),
  pageTitle: z.string().trim().min(1).max(120),
});

const blockBodySchema = z.object({
  marker: z.string().trim().max(8).optional(),
  markerTone: toneEnum.optional(),
  eyebrow: z.string().trim().max(40).optional(),
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(800).optional(),
  primaryLabel: z.string().trim().max(60).optional(),
  primaryHref: z.string().trim().max(300).optional(),
  secondaryLabel: z.string().trim().max(60).optional(),
  secondaryHref: z.string().trim().max(300).optional(),
  sortOrder: z.coerce.number().int().optional(),
  published: z.unknown().optional(),
  imageUrl: uploadedUrl.optional(),
  imagePath: uploadedPath.optional(),
});

const createBlockSchema = blockBodySchema.extend({
  title: z.string().trim().min(1).max(120),
});

const listQuery = z.object({
  category: categoryEnum.optional(),
  published: z.enum(['true', 'false', 'all']).optional().default('true'),
});

const slugParams = z.object({ slug: z.string().trim().min(1).max(140) });
const slugSectionParams = z.object({
  slug: z.string().trim().min(1).max(140),
  sectionKey: z.string().trim().min(1).max(64),
});
const idParams = z.object({ id: z.string().regex(/^[a-f0-9]{24}$/i, 'not a valid id') });
const articleIdParams = z.object({
  articleId: z.string().regex(/^[a-f0-9]{24}$/i, 'not an article id'),
});
const sectionIdParams = z.object({
  sectionId: z.string().regex(/^[a-f0-9]{24}$/i, 'not a section id'),
});

function slugify(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 140);
}

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

function uploadErrorHandler(err: unknown, _req: Request, _res: Response, next: NextFunction) {
  if (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === 'LIMIT_FILE_SIZE') {
    next(AppError.badRequest('ENGLISH_HUB_FILE_TOO_LARGE', 'Image is too large (max 10MB)'));
    return;
  }
  next(err as Error);
}

const admin: RequestHandler[] = [adminAuth as unknown as RequestHandler, requireFeature(FEATURE)];

function clearFile(relativePath: string | undefined) {
  if (!relativePath) return;
  try {
    deleteLocalUpload(relativePath);
  } catch {
    /* ignore */
  }
}

function applyCover(doc: EnglishHubArticleDoc, file: Express.Multer.File) {
  clearFile(doc.imagePath);
  const saved = saveLocalUpload(file, UPLOAD_FOLDER);
  doc.imageUrl = saved.url;
  doc.imagePath = saved.public_id;
}

function applyQuoteImage(doc: EnglishHubArticleDoc, file: Express.Multer.File) {
  clearFile(doc.quoteImagePath);
  const saved = saveLocalUpload(file, UPLOAD_FOLDER);
  doc.quoteImageUrl = saved.url;
  doc.quoteImagePath = saved.public_id;
}

function applyBanner(doc: EnglishHubSectionDoc, file: Express.Multer.File) {
  clearFile(doc.bannerImagePath);
  const saved = saveLocalUpload(file, UPLOAD_FOLDER);
  doc.bannerImageUrl = saved.url;
  doc.bannerImagePath = saved.public_id;
}

function applyBlockImage(doc: EnglishHubBlockDoc, file: Express.Multer.File) {
  clearFile(doc.imagePath);
  const saved = saveLocalUpload(file, UPLOAD_FOLDER);
  doc.imageUrl = saved.url;
  doc.imagePath = saved.public_id;
}

async function seedSections(articleId: Types.ObjectId, title: string) {
  await EnglishHubSection.insertMany(
    DEFAULT_SECTION_SEEDS.map((seed) => ({
      articleId,
      key: seed.key,
      navGroup: seed.navGroup,
      navLabel: seed.navLabel,
      icon: seed.icon,
      pageEyebrow: seed.pageEyebrow,
      pageTitle: seed.pageTitle,
      pageDescription:
        seed.key === 'overview'
          ? `Follow the story of ${title} across five acts. Understand the key events, how the characters develop and how the main themes unfold.`
          : seed.pageDescription,
      sortOrder: seed.sortOrder,
      published: true,
    })),
  );
}

const FINAL_QUIZ_SEED = DEFAULT_SECTION_SEEDS.find((s) => s.key === 'final-quiz')!;
const MUSIC_VIDEO_SEED = DEFAULT_SECTION_SEEDS.find((s) => s.key === 'music-video')!;

/**
 * Bring an older text's sidebar up to date. Its Extract walkthrough entry becomes the Final
 * Challenge (#997): this matches nothing once done, a text that already has that entry keeps both
 * (the unique index refuses the rename), and the walkthrough content is left untouched. And it
 * gets the Music Video entry (#1001) if it has none.
 */
async function upgradeNav(articleId: Types.ObjectId | string) {
  await EnglishHubSection.updateOne(
    { articleId, key: REPLACED_SECTION_KEY },
    {
      $set: {
        key: FINAL_QUIZ_SEED.key,
        navLabel: FINAL_QUIZ_SEED.navLabel,
        icon: FINAL_QUIZ_SEED.icon,
        pageEyebrow: FINAL_QUIZ_SEED.pageEyebrow,
        pageTitle: FINAL_QUIZ_SEED.pageTitle,
        pageDescription: FINAL_QUIZ_SEED.pageDescription,
      },
    },
  ).catch(() => undefined);
  // Music Video (#1001) joined the sidebar after older texts were seeded.
  await EnglishHubSection.updateOne(
    { articleId, key: MUSIC_VIDEO_SEED.key },
    {
      $setOnInsert: {
        navGroup: MUSIC_VIDEO_SEED.navGroup,
        navLabel: MUSIC_VIDEO_SEED.navLabel,
        icon: MUSIC_VIDEO_SEED.icon,
        pageEyebrow: MUSIC_VIDEO_SEED.pageEyebrow,
        pageTitle: MUSIC_VIDEO_SEED.pageTitle,
        pageDescription: MUSIC_VIDEO_SEED.pageDescription,
        sortOrder: MUSIC_VIDEO_SEED.sortOrder,
        published: true,
      },
    },
    { upsert: true },
  ).catch(() => undefined);
}

async function destroyArticleCascade(doc: EnglishHubArticleDoc) {
  const sections = await EnglishHubSection.find({ articleId: doc._id }).exec();
  const blocks = await EnglishHubBlock.find({ articleId: doc._id }).exec();
  for (const block of blocks) clearFile(block.imagePath);
  for (const section of sections) clearFile(section.bannerImagePath);
  clearFile(doc.imagePath);
  clearFile(doc.quoteImagePath);
  clearFile(doc.musicVideo?.filePath);
  await EnglishHubBlock.deleteMany({ articleId: doc._id });
  await EnglishHubSection.deleteMany({ articleId: doc._id });
  // The full text, its quizzes and every learner's progress through them go with the article.
  await Promise.all(
    [
      EnglishHubScene,
      EnglishHubFullText,
      EnglishHubReadProgress,
      EnglishHubQuiz,
      EnglishHubQuizAttempt,
      EnglishHubQuizGeneration,
      EnglishHubSectionContent,
    ].map(
      (model) => model.deleteMany({ articleId: doc._id }),
    ),
  );
  await doc.deleteOne();
}

/** The signed-in learner's id, or `null`: articles are public, progress is not. */
function optionalStudentId(req: Request): string | null {
  const token = req.cookies?.student_token;
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as { id?: string };
    return decoded?.id ? String(decoded.id) : null;
  } catch {
    return null;
  }
}

/** Articles for learners, each with the signed-in learner's progress (#997). */
async function withProgress(req: Request, docs: EnglishHubArticleDoc[]) {
  const userId = optionalStudentId(req);
  const progress = userId ? await progressByArticle(userId, docs.map((d) => d._id)) : new Map<string, number>();
  return docs.map((d) => toArticleClient(d, progress.get(String(d._id)) ?? 0));
}

function requireAdminCookie(req: Request) {
  const token = req.cookies?.admin_token;
  if (!token) throw AppError.unauthorized();
  try {
    jwt.verify(token, getJwtSecret());
  } catch {
    throw AppError.unauthorized();
  }
}

function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw AppError.badRequest('VALIDATION_ERROR', 'Request validation failed', {
      issues: parsed.error.issues.map((i) => ({
        path: ['body', ...i.path.map(String)].join('.'),
        message: i.message,
      })),
    });
  }
  return parsed.data;
}

export const englishHubModule: ServerModule = {
  key: FEATURE,
  feature: FEATURE,
  mount(app, ctx) {
    const router = Router();

    router.get('/english-hub/categories', requireFeature(FEATURE), (_req, res) => {
      res.json({ categories: ENGLISH_HUB_CATEGORIES });
    });

    router.get(
      '/english-hub/articles',
      requireFeature(FEATURE),
      validate({ query: listQuery }),
      handle(async (req, res) => {
        const { category, published } = req.query as z.infer<typeof listQuery>;
        const filter: Record<string, unknown> = {};
        if (category) filter.category = category;
        if (published === 'all') {
          requireAdminCookie(req);
        } else {
          filter.published = published !== 'false';
        }
        const docs = await EnglishHubArticle.find(filter).sort({ sortOrder: 1, title: 1 }).exec();
        res.json({ articles: await withProgress(req, docs) });
      }),
    );

    router.get(
      '/english-hub/articles/:slug',
      requireFeature(FEATURE),
      validate({ params: slugParams }),
      handle(async (req, res) => {
        const { slug } = req.params as z.infer<typeof slugParams>;
        const doc = await EnglishHubArticle.findOne({ slug, published: true }).exec();
        if (!doc) throw AppError.notFound('Article not found');
        await upgradeNav(doc._id);
        const sections = await EnglishHubSection.find({ articleId: doc._id, published: true })
          .sort({ sortOrder: 1 })
          .exec();
        res.json({
          article: (await withProgress(req, [doc]))[0],
          nav: sections.map(toNavItem),
        });
      }),
    );

    router.get(
      '/english-hub/articles/:slug/sections/:sectionKey',
      requireFeature(FEATURE),
      validate({ params: slugSectionParams }),
      handle(async (req, res) => {
        const { slug, sectionKey } = req.params as z.infer<typeof slugSectionParams>;
        const article = await EnglishHubArticle.findOne({ slug, published: true }).exec();
        if (!article) throw AppError.notFound('Article not found');
        await upgradeNav(article._id);
        const section = await EnglishHubSection.findOne({
          articleId: article._id,
          key: sectionKey.toLowerCase(),
          published: true,
        }).exec();
        if (!section) throw AppError.notFound('Section not found');
        const [navSections, blocks] = await Promise.all([
          EnglishHubSection.find({ articleId: article._id, published: true }).sort({ sortOrder: 1 }).exec(),
          EnglishHubBlock.find({ sectionId: section._id, published: true }).sort({ sortOrder: 1 }).exec(),
        ]);
        // Overview portraits and theme cards borrow the Characters / Themes pictures (#1186).
        const [characters, themes] = await Promise.all([
          publishedSection(article._id, 'characters'),
          publishedSection(article._id, 'themes'),
        ]);
        const library = pictureLibrary(characters, themes);
        res.json({
          article: (await withProgress(req, [article]))[0],
          nav: navSections.map(toNavItem),
          section: toSectionClient(section),
          blocks: blocks.map(toBlockClient).map((block) =>
            block.imageUrl ? block : { ...block, imageUrl: borrowedPicture({ name: block.title, title: block.title }, library) },
          ),
        });
      }),
    );

    router.post(
      '/english-hub/articles',
      ...admin,
      upload.single('file'),
      uploadErrorHandler,
      handle(async (req, res) => {
        const data = parseBody(createArticleSchema, req.body);
        const slug = data.slug || slugify(data.title);
        if (!slug) throw AppError.badRequest('ENGLISH_HUB_BAD_SLUG', 'Could not build a slug from the title');
        if (await EnglishHubArticle.findOne({ slug }).exec()) {
          throw new AppError('ENGLISH_HUB_SLUG_TAKEN', 409, 'An article with that slug already exists');
        }

        const doc = new EnglishHubArticle({
          title: data.title,
          author: data.author,
          slug,
          category: data.category,
          kind: data.kind ?? 'play',
          summary: data.summary,
          quoteText: data.quoteText,
          quoteAttribution: data.quoteAttribution,
          sectionCount: data.sectionCount,
          fullTextIncluded: asBool(data.fullTextIncluded, false),
          sortOrder: data.sortOrder,
          published: asBool(data.published, true),
        });
        if (data.imageUrl) doc.imageUrl = data.imageUrl;
        if (data.imagePath) doc.imagePath = data.imagePath;
        if (data.quoteImageUrl) doc.quoteImageUrl = data.quoteImageUrl;
        if (data.quoteImagePath) doc.quoteImagePath = data.quoteImagePath;
        if (req.file) applyCover(doc, req.file);
        await doc.save();
        await seedSections(doc._id, doc.title);
        const sections = await EnglishHubSection.find({ articleId: doc._id }).sort({ sortOrder: 1 }).exec();
        res.status(201).json({ article: toArticleClient(doc), nav: sections.map(toNavItem) });
      }),
    );

    router.patch(
      '/english-hub/articles/:id',
      ...admin,
      validate({ params: idParams, body: patchArticleSchema }),
      handle(async (req, res) => {
        const { id } = req.params as z.infer<typeof idParams>;
        const doc = await EnglishHubArticle.findById(id).exec();
        if (!doc) throw AppError.notFound('Article not found');
        const patch = req.body as z.infer<typeof patchArticleSchema>;
        if (patch.title !== undefined) doc.title = patch.title;
        if (patch.author !== undefined) doc.author = patch.author;
        if (patch.category !== undefined) doc.category = patch.category as typeof doc.category;
        if (patch.kind !== undefined) doc.kind = patch.kind;
        if (patch.summary !== undefined) doc.summary = patch.summary;
        if (patch.quoteText !== undefined) doc.quoteText = patch.quoteText;
        if (patch.quoteAttribution !== undefined) doc.quoteAttribution = patch.quoteAttribution;
        if (patch.sectionCount !== undefined) doc.sectionCount = patch.sectionCount;
        if (patch.fullTextIncluded !== undefined) doc.fullTextIncluded = asBool(patch.fullTextIncluded, doc.fullTextIncluded);
        if (patch.sortOrder !== undefined) doc.sortOrder = patch.sortOrder;
        if (patch.published !== undefined) doc.published = asBool(patch.published, doc.published);
        if (patch.imageUrl !== undefined) doc.imageUrl = patch.imageUrl;
        if (patch.imagePath !== undefined) {
          if (patch.imagePath !== doc.imagePath) clearFile(doc.imagePath);
          doc.imagePath = patch.imagePath;
        }
        if (patch.quoteImageUrl !== undefined) doc.quoteImageUrl = patch.quoteImageUrl;
        if (patch.quoteImagePath !== undefined) {
          if (patch.quoteImagePath !== doc.quoteImagePath) clearFile(doc.quoteImagePath);
          doc.quoteImagePath = patch.quoteImagePath;
        }
        if (patch.overviewGlance !== undefined) {
          const current = {
            ...toOverviewGlanceClient(doc.overviewGlance),
            plotBannerImagePath: doc.overviewGlance?.plotBannerImagePath || '',
            charactersBannerImagePath: doc.overviewGlance?.charactersBannerImagePath || '',
            themesBannerImagePath: doc.overviewGlance?.themesBannerImagePath || '',
            contextImagePath: doc.overviewGlance?.contextImagePath || '',
          };
          const g = patch.overviewGlance;
          if (g.plotBannerImagePath !== undefined && g.plotBannerImagePath !== current.plotBannerImagePath) {
            clearFile(current.plotBannerImagePath);
          }
          if (g.charactersBannerImagePath !== undefined && g.charactersBannerImagePath !== current.charactersBannerImagePath) {
            clearFile(current.charactersBannerImagePath);
          }
          if (g.themesBannerImagePath !== undefined && g.themesBannerImagePath !== current.themesBannerImagePath) {
            clearFile(current.themesBannerImagePath);
          }
          if (g.contextImagePath !== undefined && g.contextImagePath !== current.contextImagePath) {
            clearFile(current.contextImagePath);
          }
          if (g.topQuotes !== undefined) {
            // A picture no quote uses any more is removed from storage (#1132).
            const kept = new Set(g.topQuotes.map((quote) => quote.imagePath).filter(Boolean));
            for (const quote of current.topQuotes) {
              if (quote.imagePath && !kept.has(quote.imagePath)) clearFile(quote.imagePath);
            }
          }
          const next = { ...current, ...g };
          if (g.themes !== undefined) next.themes = g.themes;
          doc.overviewGlance = next;
          doc.markModified('overviewGlance');
        }
        if (patch.musicVideo !== undefined) {
          const current = doc.musicVideo ?? {};
          doc.musicVideo = { ...toMusicVideoClient(current), filePath: current.filePath || '', ...patch.musicVideo };
          doc.markModified('musicVideo');
        }
        if (patch.overviewVideo !== undefined) {
          const current = toOverviewVideoClient(doc.overviewVideo);
          const next = {
            ...current,
            ...patch.overviewVideo,
            highlights:
              patch.overviewVideo.highlights !== undefined
                ? patch.overviewVideo.highlights.map((h) => ({
                    title: h.title,
                    description: h.description || '',
                    icon: (h.icon || 'play') as 'play' | 'book' | 'bulb',
                  }))
                : current.highlights,
          };
          doc.overviewVideo = next;
          doc.markModified('overviewVideo');
        }
        if (patch.slug !== undefined && patch.slug !== doc.slug) {
          if (await EnglishHubArticle.findOne({ slug: patch.slug, _id: { $ne: doc._id } }).exec()) {
            throw new AppError('ENGLISH_HUB_SLUG_TAKEN', 409, 'An article with that slug already exists');
          }
          doc.slug = patch.slug;
        }
        await doc.save();
        res.json(toArticleClient(doc));
      }),
    );

    router.post(
      '/english-hub/articles/:id/image',
      ...admin,
      validate({ params: idParams }),
      upload.single('file'),
      uploadErrorHandler,
      handle(async (req, res) => {
        const { id } = req.params as z.infer<typeof idParams>;
        const doc = await EnglishHubArticle.findById(id).exec();
        if (!doc) throw AppError.notFound('Article not found');
        if (!req.file) throw AppError.badRequest('ENGLISH_HUB_NO_FILE', 'No image uploaded');
        applyCover(doc, req.file);
        await doc.save();
        res.json(toArticleClient(doc));
      }),
    );

    router.post(
      '/english-hub/articles/:id/quote-image',
      ...admin,
      validate({ params: idParams }),
      upload.single('file'),
      uploadErrorHandler,
      handle(async (req, res) => {
        const { id } = req.params as z.infer<typeof idParams>;
        const doc = await EnglishHubArticle.findById(id).exec();
        if (!doc) throw AppError.notFound('Article not found');
        if (!req.file) throw AppError.badRequest('ENGLISH_HUB_NO_FILE', 'No image uploaded');
        applyQuoteImage(doc, req.file);
        await doc.save();
        res.json(toArticleClient(doc));
      }),
    );

    router.delete(
      '/english-hub/articles/:id',
      ...admin,
      validate({ params: idParams }),
      handle(async (req, res) => {
        const { id } = req.params as z.infer<typeof idParams>;
        const doc = await EnglishHubArticle.findById(id).exec();
        if (!doc) throw AppError.notFound('Article not found');
        await destroyArticleCascade(doc);
        res.status(204).send();
      }),
    );

    // —— Sections (admin) ——
    router.get(
      '/english-hub/admin/articles/:articleId/sections',
      ...admin,
      validate({ params: articleIdParams }),
      handle(async (req, res) => {
        const { articleId } = req.params as z.infer<typeof articleIdParams>;
        await upgradeNav(articleId);
        const sections = await EnglishHubSection.find({ articleId }).sort({ sortOrder: 1 }).exec();
        res.json({ sections: sections.map(toSectionClient) });
      }),
    );

    router.post(
      '/english-hub/admin/articles/:articleId/sections',
      ...admin,
      validate({ params: articleIdParams }),
      upload.single('file'),
      uploadErrorHandler,
      handle(async (req, res) => {
        const { articleId } = req.params as z.infer<typeof articleIdParams>;
        if (!(await EnglishHubArticle.findById(articleId).exec())) throw AppError.notFound('Article not found');
        const data = parseBody(createSectionSchema, req.body);
        if (await EnglishHubSection.findOne({ articleId, key: data.key }).exec()) {
          throw new AppError('ENGLISH_HUB_SECTION_EXISTS', 409, 'That section key already exists on this article');
        }
        const doc = new EnglishHubSection({
          articleId,
          key: data.key,
          navGroup: data.navGroup,
          navLabel: data.navLabel,
          icon: data.icon || 'document',
          pageEyebrow: data.pageEyebrow || '',
          pageTitle: data.pageTitle,
          pageDescription: data.pageDescription || '',
          sortOrder: data.sortOrder ?? 0,
          published: asBool(data.published, true),
        });
        if (req.file) applyBanner(doc, req.file);
        await doc.save();
        res.status(201).json(toSectionClient(doc));
      }),
    );

    router.patch(
      '/english-hub/admin/sections/:id',
      ...admin,
      validate({ params: idParams, body: sectionBodySchema }),
      handle(async (req, res) => {
        const { id } = req.params as z.infer<typeof idParams>;
        const doc = await EnglishHubSection.findById(id).exec();
        if (!doc) throw AppError.notFound('Section not found');
        const patch = req.body as z.infer<typeof sectionBodySchema>;
        if (patch.key !== undefined && patch.key !== doc.key) {
          if (await EnglishHubSection.findOne({ articleId: doc.articleId, key: patch.key, _id: { $ne: doc._id } }).exec()) {
            throw new AppError('ENGLISH_HUB_SECTION_EXISTS', 409, 'That section key already exists on this article');
          }
          doc.key = patch.key;
        }
        if (patch.navGroup !== undefined) doc.navGroup = patch.navGroup;
        if (patch.navLabel !== undefined) doc.navLabel = patch.navLabel;
        if (patch.icon !== undefined) doc.icon = patch.icon;
        if (patch.pageEyebrow !== undefined) doc.pageEyebrow = patch.pageEyebrow;
        if (patch.pageTitle !== undefined) doc.pageTitle = patch.pageTitle;
        if (patch.pageDescription !== undefined) doc.pageDescription = patch.pageDescription;
        if (patch.sortOrder !== undefined) doc.sortOrder = patch.sortOrder;
        if (patch.published !== undefined) doc.published = asBool(patch.published, doc.published);
        if (patch.bannerImageUrl !== undefined) doc.bannerImageUrl = patch.bannerImageUrl;
        if (patch.bannerImagePath !== undefined) {
          if (patch.bannerImagePath !== doc.bannerImagePath) clearFile(doc.bannerImagePath);
          doc.bannerImagePath = patch.bannerImagePath;
        }
        await doc.save();
        res.json(toSectionClient(doc));
      }),
    );

    router.post(
      '/english-hub/admin/sections/:id/banner',
      ...admin,
      validate({ params: idParams }),
      upload.single('file'),
      uploadErrorHandler,
      handle(async (req, res) => {
        const { id } = req.params as z.infer<typeof idParams>;
        const doc = await EnglishHubSection.findById(id).exec();
        if (!doc) throw AppError.notFound('Section not found');
        if (!req.file) throw AppError.badRequest('ENGLISH_HUB_NO_FILE', 'No image uploaded');
        applyBanner(doc, req.file);
        await doc.save();
        res.json(toSectionClient(doc));
      }),
    );

    router.delete(
      '/english-hub/admin/sections/:id',
      ...admin,
      validate({ params: idParams }),
      handle(async (req, res) => {
        const { id } = req.params as z.infer<typeof idParams>;
        const doc = await EnglishHubSection.findById(id).exec();
        if (!doc) throw AppError.notFound('Section not found');
        const blocks = await EnglishHubBlock.find({ sectionId: doc._id }).exec();
        for (const block of blocks) clearFile(block.imagePath);
        await EnglishHubBlock.deleteMany({ sectionId: doc._id });
        clearFile(doc.bannerImagePath);
        await doc.deleteOne();
        res.status(204).send();
      }),
    );

    // —— Blocks (admin) ——
    router.get(
      '/english-hub/admin/sections/:sectionId/blocks',
      ...admin,
      validate({ params: sectionIdParams }),
      handle(async (req, res) => {
        const { sectionId } = req.params as z.infer<typeof sectionIdParams>;
        const blocks = await EnglishHubBlock.find({ sectionId }).sort({ sortOrder: 1 }).exec();
        res.json({ blocks: blocks.map(toBlockClient) });
      }),
    );

    router.post(
      '/english-hub/admin/sections/:sectionId/blocks',
      ...admin,
      validate({ params: sectionIdParams }),
      upload.single('file'),
      uploadErrorHandler,
      handle(async (req, res) => {
        const { sectionId } = req.params as z.infer<typeof sectionIdParams>;
        const section = await EnglishHubSection.findById(sectionId).exec();
        if (!section) throw AppError.notFound('Section not found');
        const data = parseBody(createBlockSchema, req.body);
        const doc = new EnglishHubBlock({
          articleId: section.articleId,
          sectionId: section._id,
          marker: data.marker || '',
          markerTone: data.markerTone || 'violet',
          eyebrow: data.eyebrow || '',
          title: data.title,
          description: data.description || '',
          primaryLabel: data.primaryLabel || '',
          primaryHref: data.primaryHref || '',
          secondaryLabel: data.secondaryLabel || 'Read more →',
          secondaryHref: data.secondaryHref || '',
          sortOrder: data.sortOrder ?? 0,
          published: asBool(data.published, true),
          imageUrl: data.imageUrl || '',
          imagePath: data.imagePath || '',
        });
        if (req.file) applyBlockImage(doc, req.file);
        await doc.save();
        res.status(201).json(toBlockClient(doc));
      }),
    );

    router.patch(
      '/english-hub/admin/blocks/:id',
      ...admin,
      validate({ params: idParams, body: blockBodySchema }),
      handle(async (req, res) => {
        const { id } = req.params as z.infer<typeof idParams>;
        const doc = await EnglishHubBlock.findById(id).exec();
        if (!doc) throw AppError.notFound('Block not found');
        const patch = req.body as z.infer<typeof blockBodySchema>;
        if (patch.marker !== undefined) doc.marker = patch.marker;
        if (patch.markerTone !== undefined) doc.markerTone = patch.markerTone;
        if (patch.eyebrow !== undefined) doc.eyebrow = patch.eyebrow;
        if (patch.title !== undefined) doc.title = patch.title;
        if (patch.description !== undefined) doc.description = patch.description;
        if (patch.primaryLabel !== undefined) doc.primaryLabel = patch.primaryLabel;
        if (patch.primaryHref !== undefined) doc.primaryHref = patch.primaryHref;
        if (patch.secondaryLabel !== undefined) doc.secondaryLabel = patch.secondaryLabel;
        if (patch.secondaryHref !== undefined) doc.secondaryHref = patch.secondaryHref;
        if (patch.sortOrder !== undefined) doc.sortOrder = patch.sortOrder;
        if (patch.published !== undefined) doc.published = asBool(patch.published, doc.published);
        if (patch.imageUrl !== undefined) doc.imageUrl = patch.imageUrl;
        if (patch.imagePath !== undefined) {
          if (patch.imagePath !== doc.imagePath) clearFile(doc.imagePath);
          doc.imagePath = patch.imagePath;
        }
        await doc.save();
        res.json(toBlockClient(doc));
      }),
    );

    router.post(
      '/english-hub/admin/blocks/:id/image',
      ...admin,
      validate({ params: idParams }),
      upload.single('file'),
      uploadErrorHandler,
      handle(async (req, res) => {
        const { id } = req.params as z.infer<typeof idParams>;
        const doc = await EnglishHubBlock.findById(id).exec();
        if (!doc) throw AppError.notFound('Block not found');
        if (!req.file) throw AppError.badRequest('ENGLISH_HUB_NO_FILE', 'No image uploaded');
        applyBlockImage(doc, req.file);
        await doc.save();
        res.json(toBlockClient(doc));
      }),
    );

    router.delete(
      '/english-hub/admin/blocks/:id',
      ...admin,
      validate({ params: idParams }),
      handle(async (req, res) => {
        const { id } = req.params as z.infer<typeof idParams>;
        const doc = await EnglishHubBlock.findById(id).exec();
        if (!doc) throw AppError.notFound('Block not found');
        clearFile(doc.imagePath);
        await doc.deleteOne();
        res.status(204).send();
      }),
    );

    // Read the Full Text: storage, learner reads, admin import + edit (#925).
    mountFullText(router, ctx.engine);
    // Quizzes and Act by Act, built from that text (#928).
    mountQuizzes(router, ctx.engine);
    // Every other study page, imported from its own document (#961).
    mountSections(router, ctx.engine);
    mountMusicVideo(router);

    app.use('/api', router);
  },
};
